// Raid-Verarbeitung: verbindet Twitch-Ereignisse, Teilnehmererfassung, Avatar-Zuordnung und
// Wiedergabe-Warteschlange. Enthält außerdem die Test-Raid-Simulation.
import { EventEmitter } from 'node:events';
import { AvatarPool, leaderAvatar } from '../../public/shared/avatar-catalog.js';
import { resolveScene } from '../../public/shared/scenes.js';
import { DEFAULT_IGNORED_USERS } from '../settings.js';
import { newId, LruSet } from '../util.js';

const TEST_NAMES = [
  'MangoSticky', 'TukTukTina', 'PadThaiPeter', 'SomTamSam', 'ElefantEmil', 'KokosKalle', 'DurianDani',
  'ChangBeerChris', 'NoodleNora', 'BangkokBen', 'ChiangMaiMia', 'PhuketPaul', 'LotusLena', 'MuayThaiMax',
  'SiamSophie', 'GoldenBuddyBob', 'RiceFieldRita', 'ScooterSven', 'SatayStefan', 'LemongrassLea',
  'FrangipaniFee', 'GeckoGerd', 'MonsoonMoni', 'NightMarketNico', 'BubbleTeaBea', 'KhaoSanKai',
  'OrchidOlga', 'RambutanRalf', 'SongkranSusi', 'TempleTom', 'LongtailLuke', 'JasmineJule',
  'KrabiKarl', 'PapayaPia', 'SukhothaiSven', 'ChiliChantal', 'MangosteenMo', 'HammockHanna',
  'RiverRaftRudi', 'CoconutCleo', 'SpicySpencer', 'TamarindTim', 'IslandIda', 'GreenCurryGabi',
];
const TEST_COLORS = ['#FF4500', '#1E90FF', '#9ACD32', '#FF69B4', '#DAA520', '#00FF7F', '#8A2BE2', '#D2691E', '#5F9EA0', '#B22222'];

export class RaidProcessor extends EventEmitter {
  constructor({ settings, capture, queue, getMe, log, timers = globalThis, announce = null }) {
    super();
    this.settings = settings;
    this.capture = capture;
    this.queue = queue;
    this.getMe = getMe;
    this.log = log || { info() {}, warn() {} };
    this.timers = timers;
    this.seenRaids = new LruSet(200);
    this.history = [];
    this.testTimers = new Set();
    this.announce = announce; // async (leaderName) => URL der Durchsage oder null
    this.meta = new Map(); // raidId -> { skipAnimation, test, direct, gather, pool, leaderAvatar }

    capture.on('started', (v) => this._onStarted(v));
    capture.on('participant', (v, p, id) => this._onJoin(id, p));
    capture.on('complete', (res) => this._onCaptureComplete(res));
  }

  /** Soll diese Erfassung live im Overlay (Bahnhof + Countdown) gezeigt werden? */
  _wantsGather(meta) {
    if (meta.skipAnimation || meta.direct) return false;
    return meta.test || this.settings.get().animation.enabled;
  }

  _onStarted(v) {
    const meta = this.meta.get(v.id) || {};
    this.meta.set(v.id, meta);
    meta.pool = new AvatarPool();
    meta.leaderAvatar = leaderAvatar(); // bei jedem Raid ein anderer Lokführer
    meta.gather = this._wantsGather(meta);
    const anim = this.settings.get().animation;
    meta.scene = resolveScene(anim.country, anim.vehicle); // bei "Zufall" je Raid neu
    // Bahnhofsdurchsage nur beim Zug (Bus, Tuk-Tuk & Co. kündigen sich nur mit dem Gong an)
    if (this.announce && !meta.skipAnimation && meta.scene.vehicle === 'train') {
      meta.announceP = Promise.resolve(this.announce(v.leader.name)).catch(() => null);
      meta.announceP.then((url) => {
        meta.announceUrl = url;
        if (url && meta.gather && this.capture.open.has(v.id)) this.emit('gather', { type: 'gather-announce', id: v.id, url });
      });
    }
    if (meta.gather) {
      this.emit('gather', {
        type: 'gather-start',
        raid: { id: v.id, leader: { ...v.leader, avatar: meta.leaderAvatar }, viewers: v.viewers, test: v.test, scene: meta.scene },
        remainingMs: Math.max(0, v.localEndsAt - Date.now()),
        windowSeconds: v.windowSeconds,
      });
    }
  }

  _onJoin(id, p) {
    const meta = this.meta.get(id);
    if (!meta) return;
    p.avatar = meta.pool.next();
    if (meta.gather) {
      this.emit('gather', { type: 'gather-join', id, participant: { id: p.id, login: p.login, name: p.name, color: p.color, avatar: p.avatar } });
    }
  }

  /** Laufende, sichtbare Erfassungen (für Overlays, die sich während der Erfassung verbinden). */
  gatherState() {
    return this.capture.list().flatMap((v) => {
      const meta = this.meta.get(v.id);
      const s = this.capture.open.get(v.id);
      if (!meta?.gather || !s) return [];
      return [{
        raid: { id: v.id, leader: { ...v.leader, avatar: meta.leaderAvatar }, viewers: v.viewers, test: v.test, announce: meta.announceUrl || null, scene: meta.scene },
        remainingMs: Math.max(0, v.localEndsAt - Date.now()),
        windowSeconds: v.windowSeconds,
        participants: [...s.participants.values()].map((p) => ({ id: p.id, login: p.login, name: p.name, color: p.color, avatar: p.avatar })),
      }];
    });
  }

  /** Prüft, ob ein Chatter ignoriert werden soll (Bots, eigener Kanal, manuelle Liste). */
  isIgnored(userId, login) {
    const c = this.settings.get().capture;
    const me = this.getMe();
    if (c.ignoreBroadcaster && me && userId === me.id) return true;
    if (c.ignoredUsers.includes(login)) return true;
    if (c.ignoreKnownBots && DEFAULT_IGNORED_USERS.includes(login)) return true;
    return false;
  }

  /** Eingehendes Raid-Ereignis von EventSub. */
  handleRaid(ev) {
    const me = this.getMe();
    // Nur eingehende Raids: Ziel muss der verbundene Kanal sein, Quelle darf nicht der eigene Kanal sein.
    if (!me || ev.toId !== me.id || ev.fromId === me.id) {
      this.log.info(`Raid ignoriert (nicht eingehend): ${ev.fromLogin} -> ${ev.toId}`);
      return null;
    }
    const key = ev.eventId || `${ev.fromId}:${Math.floor(ev.ts / 60000)}`;
    if (!this.seenRaids.addIfNew(key)) {
      this.log.info(`Doppeltes Raid-Ereignis ignoriert (${ev.fromLogin}).`);
      return null;
    }
    const a = this.settings.get().animation;
    const raid = {
      id: newId('raid_'),
      ts: ev.ts,
      viewers: ev.viewers,
      leader: { id: ev.fromId, login: ev.fromLogin, name: ev.fromName || ev.fromLogin },
      test: false,
    };
    const below = ev.viewers < a.minViewers;
    this.log.info(`Eingehender Raid von ${raid.leader.name} (${ev.viewers} Zuschauer laut Twitch). Erfassung läuft ${this.settings.get().capture.windowSeconds} s.`);
    if (below) this.log.info(`Raid unter Mindestgröße (${a.minViewers}) – wird erfasst, aber nicht animiert.`);
    raid.skipAnimation = below;
    this._startCapture(raid);
    return raid;
  }

  handleChat(msg) {
    const me = this.getMe();
    if (msg.broadcasterId && me && msg.broadcasterId !== me.id) return; // nur eigener Chat
    this.capture.onChat(msg);
  }

  _startCapture(raid, { direct = false } = {}) {
    const windowSeconds = raid.windowSeconds ?? this.settings.get().capture.windowSeconds;
    this.meta.set(raid.id, { skipAnimation: !!raid.skipAnimation, test: !!raid.test, direct });
    return this.capture.start(raid, windowSeconds);
  }

  _onCaptureComplete(res) {
    const meta = this.meta.get(res.id) || {};
    this.meta.delete(res.id);
    const pool = meta.pool || new AvatarPool();
    const participants = res.participants.map((p) => ({ id: p.id, login: p.login, name: p.name, color: p.color, avatar: p.avatar || pool.next() }));
    const pkg = {
      id: res.id,
      test: !!res.test,
      viewers: res.viewers,
      windowSeconds: res.windowSeconds,
      leader: { ...res.leader, avatar: meta.leaderAvatar || leaderAvatar() },
      scene: meta.scene || resolveScene(this.settings.get().animation.country, this.settings.get().animation.vehicle),
      participants,
      capturedAt: Date.now(),
    };
    this.log.info(`Erfassung abgeschlossen: ${res.leader.name} – ${participants.length} Teilnehmer (Twitch meldete ${res.viewers}; ${res.stats.messages} Nachrichten im Fenster, ${res.stats.late} danach).`);
    this.history.unshift({ id: pkg.id, leader: res.leader.name, viewers: res.viewers, count: participants.length, test: pkg.test, at: Date.now() });
    this.history = this.history.slice(0, 25);
    this.emit('history');
    const anim = this.settings.get().animation;
    if (meta.skipAnimation || (!anim.enabled && !pkg.test)) {
      if (!meta.skipAnimation) this.log.info('Animation ist deaktiviert – Raid wird nicht abgespielt.');
      if (meta.gather) this.emit('gather', { type: 'gather-cancel', id: res.id });
      return;
    }
    if (!meta.announceP) { this.queue.enqueue(pkg); return; }
    // Auf die Durchsage höchstens kurz warten, damit der Raid nie hängen bleibt
    const timeout = new Promise((r) => this.timers.setTimeout(() => r(null), 6000));
    Promise.race([meta.announceP, timeout]).then((url) => {
      pkg.announce = url || null;
      this.queue.enqueue(pkg);
    });
  }

  /**
   * Test-Raid ohne Twitch.
   * mode 'direct':  Teilnehmer werden sofort erzeugt, Animation startet direkt.
   * mode 'capture': Es läuft eine echte Erfassungsphase mit simulierten Chatnachrichten
   *                 (inkl. Mehrfachnachrichten und Nachrichten nach Fensterende).
   */
  simulateRaid({ count = 10, leaderName = 'Testraider', mode = 'direct', windowSeconds } = {}) {
    const n = Math.max(0, Math.min(500, Math.floor(Number(count) || 0)));
    const leaderLogin = String(leaderName || 'Testraider').replace(/[^\w]/g, '').slice(0, 25) || 'Testraider';
    const raid = {
      id: newId('test_'),
      ts: Date.now(),
      viewers: Math.max(n, Math.round(n * 2.5 + 3)),
      leader: { id: `test-${leaderLogin.toLowerCase()}`, login: leaderLogin.toLowerCase(), name: leaderLogin },
      test: true,
    };
    const users = Array.from({ length: n }, (_, i) => {
      const base = TEST_NAMES[i % TEST_NAMES.length];
      const name = i < TEST_NAMES.length ? base : `${base}${Math.floor(i / TEST_NAMES.length) + 1}`;
      return { userId: `testuser-${i}`, login: name.toLowerCase(), name, color: TEST_COLORS[i % TEST_COLORS.length] };
    });

    if (mode === 'capture') {
      const win = Math.max(3, Math.min(300, Number(windowSeconds) || this.settings.get().capture.windowSeconds));
      raid.windowSeconds = win;
      this._startCapture(raid);
      const winMs = win * 1000;
      this.log.info(`Test-Raid (mit Erfassung, ${win} s) von ${raid.leader.name}: ${n} simulierte Chatter.`);
      users.forEach((u, i) => {
        const at = Math.floor((winMs * 0.9) * ((i + 0.5) / Math.max(1, n)));
        this._later(at, () => this.capture.onChat({ ...u, ts: raid.ts + at }));
        // Jeder dritte schreibt mehrfach – darf nur einmal zählen.
        if (i % 3 === 0) this._later(Math.min(winMs - 200, at + 400), () => this.capture.onChat({ ...u, ts: raid.ts + Math.min(winMs - 200, at + 400) }));
      });
      // Nachzügler nach Fensterende – dürfen NICHT gezählt werden.
      this._later(winMs + 300, () => this.capture.onChat({ userId: 'testuser-late', login: 'zuspaetzug', name: 'ZuSpaetZug', ts: raid.ts + winMs + 300 }));
      // Der Raidleader selbst zählt nicht als Teilnehmer.
      this._later(500, () => this.capture.onChat({ userId: raid.leader.id, login: raid.leader.login, name: raid.leader.name, ts: raid.ts + 500 }));
    } else {
      this.log.info(`Test-Raid (direkt) von ${raid.leader.name} mit ${n} Teilnehmern.`);
      raid.windowSeconds = 0;
      const s = this._startCapture(raid, { direct: true });
      for (const u of users) this.capture.onChat({ ...u, ts: raid.ts });
      this.capture.finalize(s.id);
    }
    return raid;
  }

  _later(ms, fn) {
    const t = this.timers.setTimeout(() => { this.testTimers.delete(t); fn(); }, ms);
    this.testTimers.add(t);
  }

  stop() {
    for (const t of this.testTimers) this.timers.clearTimeout(t);
  }
}
