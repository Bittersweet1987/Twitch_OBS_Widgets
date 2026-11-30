// Zusammenbau der Anwendung. Getrennt von index.js, damit Tests eine Instanz erzeugen können.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger, writeJsonAtomic, readJson } from './util.js';
import { SettingsStore } from './settings.js';
import { Hub } from './ws.js';
import { createHttpServer } from './http.js';
import { TwitchAuth } from './twitch/auth.js';
import { Helix } from './twitch/helix.js';
import { EventSubClient } from './twitch/eventsub.js';
import { CaptureManager } from './raid/capture.js';
import { PlaybackQueue } from './raid/queue.js';
import { RaidProcessor } from './raid/processor.js';
import { obsInfo, obsSetup } from './obs.js';
import { Updater } from './update.js';
import { Announcer } from './tts.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_INFO = readJson(path.join(ROOT, 'app.json'), { name: 'Raid Train', version: '0.0.0' });

export function createApp({ dataDir = path.join(ROOT, 'data'), port, fetchImpl, WebSocketImpl, quiet = false, onRestart } = {}) {
  logger.quiet = quiet;
  const log = (s) => logger.scope(s);
  const settings = new SettingsStore(path.join(dataDir, 'settings.json'));
  const hub = new Hub();
  let boundPort = port ?? APP_INFO.port ?? settings.get().server.port;

  const auth = new TwitchAuth({
    file: path.join(dataDir, 'tokens.json'),
    getClientId: () => settings.get().twitch.clientId || APP_INFO.twitchClientId || '',
    fetch: fetchImpl,
    log: log('twitch'),
  });
  const helix = new Helix({ auth, fetch: fetchImpl });
  const eventsub = new EventSubClient({ helix, getUser: () => auth.user, WebSocketImpl, log: log('eventsub') });
  const updater = new Updater({ appInfo: APP_INFO, rootDir: ROOT, dataDir, fetch: fetchImpl, log: log('update') });

  let processor;
  const capture = new CaptureManager({ isIgnored: (id, login) => processor.isIgnored(id, login) });
  const queue = new PlaybackQueue({
    file: path.join(dataDir, 'queue.json'),
    getOverlays: () => hub.byRole('overlay', 'preview'),
    log: log('queue'),
  });
  const announcer = new Announcer({ dir: path.join(dataDir, 'tts'), log: log('audio'), enabled: process.platform === 'win32' && !quiet });
  const announce = (leaderName) => {
    const a = settings.get().audio;
    if (!a.enabled || !a.announcement) return null;
    return announcer.get(Announcer.fill(a.announcementText, { leader: leaderName }));
  };
  processor = new RaidProcessor({ settings, capture, queue, getMe: () => auth.user, log: log('raid'), announce });

  // Offene Erfassungen überleben einen Neustart.
  const capFile = path.join(dataDir, 'captures.json');
  capture.restore(readJson(capFile, []));
  let capSaveTimer = null;
  const saveCaptures = () => {
    clearTimeout(capSaveTimer);
    capSaveTimer = setTimeout(() => { try { writeJsonAtomic(capFile, capture.snapshot()); } catch { /* egal */ } }, 400);
  };

  // ---- Zustand an Einstellungsseiten melden -------------------------------------------------
  let obsStatus = { connected: null, error: null, info: null, checkedAt: null };
  const state = () => ({
    app: { name: APP_INFO.name, version: APP_INFO.version, releaseDate: APP_INFO.releaseDate, port: boundPort, launcher: updater.underLauncher },
    twitch: auth.publicState(),
    eventsub: eventsub.publicState(),
    captures: capture.list(),
    queue: queue.view(),
    overlays: {
      obs: hub.byRole('overlay').length,
      preview: hub.byRole('preview').length,
    },
    obs: obsStatus,
    update: updater.publicState(),
    history: processor.history,
  });
  let stateTimer = null;
  const pushState = () => {
    if (stateTimer) return;
    stateTimer = setTimeout(() => {
      stateTimer = null;
      hub.broadcast(['admin'], { type: 'state', state: state() });
    }, 50);
  };

  auth.on('change', pushState);
  eventsub.on('state', pushState);
  updater.on('change', pushState);
  capture.on('started', () => { pushState(); saveCaptures(); });
  capture.on('participant', () => { pushState(); saveCaptures(); });
  capture.on('complete', () => { pushState(); saveCaptures(); });
  queue.on('change', pushState);
  processor.on('history', pushState);
  // Live-Sammelphase: Bahnhof + Countdown + eintreffende Chatter im Overlay
  processor.on('gather', (msg) => hub.broadcast(['overlay', 'preview'], msg));
  logger.on('entry', (entry) => hub.broadcast(['admin'], { type: 'log', entry }));

  // ---- Twitch-Ereignisse ---------------------------------------------------------------------
  eventsub.on('raid', (ev) => processor.handleRaid(ev));
  eventsub.on('chat', (msg) => processor.handleChat(msg));
  eventsub.on('revoked', () => pushState());

  const startTwitch = async () => {
    if (!auth.tokens || auth.status === 'expired') return;
    auth.startValidationLoop();
    try {
      const u = await helix.getUser(auth.user.id);
      if (u?.display_name) auth.setDisplayName(u.display_name);
    } catch (e) {
      log('twitch').warn(`Profil konnte nicht geladen werden: ${e.message}`);
    }
    eventsub.restart();
  };
  auth.on('connected', () => startTwitch());
  auth.on('disconnected', () => eventsub.stop());

  // ---- WebSocket-Nachrichten -----------------------------------------------------------------
  hub.on('connect', (conn) => {
    if (conn.meta.role === 'admin') {
      conn.send({ type: 'state', state: state() });
      conn.send({ type: 'logs', entries: logger.entries.slice(-120) });
      conn.send({ type: 'settings', settings: settings.adminView() });
    } else {
      conn.send({ type: 'hello', settings: settings.overlayView(), role: conn.meta.role });
      log('overlay').info(`${conn.meta.role === 'overlay' ? 'OBS-Browser-Quelle' : 'Vorschau'} verbunden.`);
      if (!queue.current) {
        for (const g of processor.gatherState()) conn.send({ type: 'gather-sync', ...g });
      }
      queue.onOverlayConnected(conn);
    }
    pushState();
  });
  hub.on('disconnect', (conn) => {
    if (conn.meta.role !== 'admin') {
      log('overlay').info(`${conn.meta.role === 'overlay' ? 'OBS-Browser-Quelle' : 'Vorschau'} getrennt.`);
      queue.onOverlayGone(conn.id);
    }
    pushState();
  });
  hub.on('message', (conn, msg) => {
    if (conn.meta.role === 'admin') return;
    if (msg.type === 'started') queue.onStarted(conn.id, msg.id, msg.duration);
    else if (msg.type === 'done') queue.onDone(conn.id, msg.id);
  });

  settings.on('change', (next, prev) => {
    hub.broadcast(['overlay', 'preview'], { type: 'settings', settings: settings.overlayView() });
    hub.broadcast(['admin'], { type: 'settings', settings: settings.adminView() });
    if (next.twitch.clientId !== prev.twitch.clientId && auth.tokens) {
      log('twitch').warn('Client-ID geändert – bitte Twitch neu anmelden.');
    }
  });

  // ---- OBS ------------------------------------------------------------------------------------
  const obsCfg = (b = {}) => {
    const o = settings.get().obs;
    return { host: b.host || o.host, port: b.port || o.port, password: b.password || o.password };
  };
  const overlayUrl = () => `http://localhost:${boundPort}/overlay`;
  const runObs = async (fn) => {
    try {
      const r = await fn();
      obsStatus = { connected: true, error: null, info: r.info || obsStatus.info, checkedAt: Date.now() };
      return r;
    } catch (e) {
      obsStatus = { connected: false, error: e.message, info: null, checkedAt: Date.now() };
      throw e;
    } finally {
      pushState();
    }
  };

  updater.on('restart', () => {
    setTimeout(() => onRestart?.(), 400);
  });

  // ---- REST-API ------------------------------------------------------------------------------
  const routes = {
    'GET /api/health': () => ({ ok: true, name: APP_INFO.name, version: APP_INFO.version }),
    'GET /api/version': () => ({ ...APP_INFO, twitchClientId: undefined }),
    'GET /api/state': () => state(),
    'GET /api/settings': () => settings.adminView(),
    'PUT /api/settings': (body) => {
      // Leeres OBS-Passwort im Formular = unverändert lassen
      if (body?.obs && (body.obs.password === '' || body.obs.password == null)) delete body.obs.password;
      settings.update(body);
      return settings.adminView();
    },
    'POST /api/twitch/connect': () => auth.startDeviceFlow(),
    'POST /api/twitch/cancel': () => { auth.cancelDeviceFlow(); return { ok: true }; },
    'POST /api/twitch/disconnect': async () => { await auth.disconnect(); return { ok: true }; },
    'POST /api/twitch/reconnect': () => { eventsub.restart(); return { ok: true }; },
    'POST /api/obs/test': (b) => runObs(async () => {
      const info = await obsInfo(obsCfg(b));
      log('obs').info(`OBS verbunden (OBS ${info.obsVersion}, WebSocket ${info.wsVersion}).`);
      return { info };
    }),
    'POST /api/obs/clear-password': () => { settings.update({ obs: { password: '' } }); return settings.adminView(); },
    'POST /api/obs/setup': (b) => runObs(async () => {
      const o = settings.get().obs;
      const mode = b.mode === 'existing' ? 'existing' : 'new';
      const sceneName = mode === 'existing' ? (b.existingScene || o.existingScene) : (b.sceneName || o.sceneName);
      const res = await obsSetup(obsCfg(b), {
        mode, sceneName,
        sourceName: b.sourceName || o.sourceName,
        embedInto: mode === 'new' ? (b.embedInto || o.embedInto || []) : [],
        url: overlayUrl(),
      });
      log('obs').info(`OBS eingerichtet: ${res.steps.join(', ') || 'alles schon vorhanden'}.`);
      const info = await obsInfo(obsCfg(b));
      return { ...res, info };
    }),
    'POST /api/announce/test': async (b) => {
      const url = await announcer.get(Announcer.fill(b.text || settings.get().audio.announcementText, { leader: b.leader || 'Testraider' }));
      if (!url) throw new Error('Keine deutsche Windows-Stimme gefunden (Windows-Einstellungen → Zeit und Sprache → Sprache: Deutsch mit Sprachausgabe installieren).');
      return { url };
    },
    'POST /api/update/check': () => updater.check(),
    'POST /api/update/install': () => updater.install(),
    'POST /api/test-raid': (b) => {
      const raid = processor.simulateRaid({ count: b.count, leaderName: b.leaderName, mode: b.mode, windowSeconds: b.windowSeconds });
      return { ok: true, id: raid.id, overlays: hub.byRole('overlay', 'preview').length };
    },
    'POST /api/capture/finish': (b) => ({ ok: !!capture.finalize(b.id) }),
    'POST /api/queue/skip': () => ({ ok: queue.skip() }),
    'POST /api/queue/clear': () => { queue.clear(); return { ok: true }; },
  };

  const server = createHttpServer({ publicDir: path.join(ROOT, 'public'), routes, hub, log: log('http'), extraStatic: { '/tts/': path.join(dataDir, 'tts') } });
  let updateTimer = null;

  return {
    settings, hub, auth, eventsub, capture, queue, processor, server, updater,
    listen() {
      const p = port ?? APP_INFO.port ?? settings.get().server.port;
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(p, '127.0.0.1', () => {
          server.off('error', reject);
          boundPort = server.address().port;
          if (auth.tokens) startTwitch();
          if (updater.underLauncher) {
            // Beim Start und danach alle 6 Stunden nach Updates sehen
            setTimeout(() => updater.check(), 4000).unref();
            updateTimer = setInterval(() => updater.check(), 6 * 3600 * 1000);
            updateTimer.unref();
          }
          resolve(boundPort);
        });
      });
    },
    async close() {
      clearInterval(updateTimer);
      eventsub.stop();
      auth.stop();
      capture.stop();
      queue.stop();
      processor.stop();
      hub.stop();
      clearTimeout(capSaveTimer);
      await new Promise((r) => server.close(() => r()));
    },
  };
}
