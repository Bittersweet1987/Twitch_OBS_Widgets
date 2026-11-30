// Einstellungsverwaltung: Standardwerte, Validierung, dauerhafte Speicherung in data/settings.json.
import { EventEmitter } from 'node:events';
import { readJson, writeJsonAtomic, clamp } from './util.js';
import { COUNTRY_IDS, VEHICLE_IDS } from '../public/shared/scenes.js';

export const DEFAULT_IGNORED_USERS = [
  'nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot',
  'soundalerts', 'sery_bot', 'kofistreambot', 'botrixoficial', 'commanderroot',
  'streamerbot', 'pokemoncommunitygame', 'blerp', 'own3d', 'lumiastream',
];

export const DEFAULT_SETTINGS = Object.freeze({
  twitch: {
    clientId: '',
  },
  capture: {
    windowSeconds: 30,
    ignoreBroadcaster: true,
    ignoreKnownBots: true,
    ignoredUsers: [],
  },
  animation: {
    enabled: true,
    speed: 1.0,
    minViewers: 1,
    showLeaderName: true,
    showParticipantNames: true,
    background: 'scene', // 'scene' = komplette Illustration, 'transparent' = nur Bahnsteig, Gleis & Zug
    stationNameEn: 'RAID JUNCTION',
    country: 'TH', // DE | AT | CH | TH | random
    vehicle: 'train', // train | bus | motorbike | tuktuk | saleng | random
  },
  audio: {
    enabled: true,
    volume: 0.6,
    announcement: true,
    announcementText: 'Achtung an Gleis 1. Der Raid Train aus dem Kanal {leader} fährt ein. Bitte Vorsicht an der Bahnsteigkante.',
  },
  obs: {
    host: '127.0.0.1',
    port: 4455,
    password: '',
    mode: 'new', // 'new' = neue Szene samt Quelle, 'existing' = Quelle in eine oder mehrere bestehende Szenen
    sceneName: 'Raid Train',
    scenes: [],
    sourceName: 'Raid Train',
  },
  test: {
    count: 10,
    leaderName: 'Testraider',
    mode: 'capture', // 'capture' = mit Erfassungsphase, 'direct' = direkt
    windowSeconds: 15,
  },
  server: {
    port: 4580,
  },
});

function str(v, fallback, max = 60) {
  if (typeof v !== 'string') return fallback;
  return v.trim().slice(0, max);
}
function pickId(v, allowed, fallback) {
  return allowed.includes(v) ? v : fallback;
}

function bool(v, fallback) {
  return typeof v === 'boolean' ? v : fallback;
}
function num(v, fallback, min, max) {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}

/** Bringt beliebige Eingaben in eine gültige Einstellungsstruktur. */
export function sanitizeSettings(input, base = DEFAULT_SETTINGS) {
  const i = input && typeof input === 'object' ? input : {};
  const t = i.twitch || {};
  const c = i.capture || {};
  const a = i.animation || {};
  const au = i.audio || {};
  const s = i.server || {};
  const o = i.obs || {};
  const te = i.test || {};
  const ignored = Array.isArray(c.ignoredUsers) ? c.ignoredUsers : base.capture.ignoredUsers;
  return {
    twitch: {
      clientId: str(t.clientId, base.twitch.clientId, 64).replace(/[^a-zA-Z0-9]/g, ''),
    },
    capture: {
      windowSeconds: Math.round(num(c.windowSeconds, base.capture.windowSeconds, 5, 300)),
      ignoreBroadcaster: bool(c.ignoreBroadcaster, base.capture.ignoreBroadcaster),
      ignoreKnownBots: bool(c.ignoreKnownBots, base.capture.ignoreKnownBots),
      ignoredUsers: [...new Set(ignored
        .map((u) => String(u).trim().toLowerCase().replace(/^@/, ''))
        .filter((u) => /^[a-z0-9_]{1,25}$/.test(u)))].slice(0, 200),
    },
    animation: {
      enabled: bool(a.enabled, base.animation.enabled),
      speed: Math.round(num(a.speed, base.animation.speed, 0.4, 1.5) * 100) / 100,
      minViewers: Math.round(num(a.minViewers, base.animation.minViewers, 0, 100000)),
      showLeaderName: bool(a.showLeaderName, base.animation.showLeaderName),
      showParticipantNames: bool(a.showParticipantNames, base.animation.showParticipantNames),
      background: a.background === 'transparent' ? 'transparent' : (a.background === 'scene' ? 'scene' : base.animation.background),
      stationNameEn: str(a.stationNameEn, base.animation.stationNameEn, 24) || DEFAULT_SETTINGS.animation.stationNameEn,
      country: pickId(a.country, [...COUNTRY_IDS, 'random'], base.animation.country || 'TH'),
      vehicle: pickId(a.vehicle, [...VEHICLE_IDS, 'random'], base.animation.vehicle || 'train'),
    },
    audio: {
      enabled: bool(au.enabled, base.audio.enabled),
      volume: Math.round(num(au.volume, base.audio.volume, 0, 1) * 100) / 100,
      announcement: bool(au.announcement, base.audio.announcement),
      announcementText: str(au.announcementText, base.audio.announcementText, 300) || DEFAULT_SETTINGS.audio.announcementText,
    },
    obs: {
      host: str(o.host, base.obs.host, 120).replace(/[^\w.\-:[\]]/g, '') || '127.0.0.1',
      port: Math.round(num(o.port, base.obs.port, 1, 65535)),
      password: typeof o.password === 'string' ? o.password.slice(0, 200) : base.obs.password,
      mode: o.mode === 'existing' ? 'existing' : (o.mode === 'new' ? 'new' : base.obs.mode),
      sceneName: str(o.sceneName, base.obs.sceneName, 80) || 'Raid Train',
      sourceName: str(o.sourceName, base.obs.sourceName, 80) || 'Raid Train',
      scenes: Array.isArray(o.scenes) ? [...new Set(o.scenes.map((x) => String(x).slice(0, 80)).filter(Boolean))].slice(0, 50) : base.obs.scenes,
    },
    test: {
      count: Math.round(num(te.count, base.test?.count ?? 10, 0, 500)),
      leaderName: str(te.leaderName, base.test?.leaderName ?? 'Testraider', 25).replace(/[^\w]/g, '') || 'Testraider',
      mode: te.mode === 'direct' ? 'direct' : (te.mode === 'capture' ? 'capture' : (base.test?.mode || 'capture')),
      windowSeconds: Math.round(num(te.windowSeconds, base.test?.windowSeconds ?? 15, 3, 300)),
    },
    server: {
      port: Math.round(num(s.port, base.server.port, 1024, 65535)),
    },
  };
}

function merge(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object'
      ? merge(base[k], v)
      : v;
  }
  return out;
}

export class SettingsStore extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.data = sanitizeSettings(file ? readJson(file, {}) : {});
  }
  get() {
    return this.data;
  }
  /** Teil-Update; gibt die neuen Einstellungen zurück. */
  update(patch) {
    const next = sanitizeSettings(merge(this.data, patch), this.data);
    const prev = this.data;
    this.data = next;
    if (this.file) writeJsonAtomic(this.file, next);
    this.emit('change', next, prev);
    return next;
  }
  /** Für die Einstellungsseite: Passwörter werden nicht mitgeschickt. */
  adminView() {
    const d = this.data;
    return { ...d, obs: { ...d.obs, password: '', hasPassword: !!d.obs.password } };
  }

  /** Einstellungen, die das Overlay kennen muss (keine Twitch-Daten). */
  overlayView() {
    const { animation, audio } = this.data;
    return { animation, audio };
  }
}
