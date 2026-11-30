// Ablaufsteuerung im Band-Stil (unten im Stream):
//  1. Sammelphase: Bahnhof über die ganze Breite, jeder Chatter läuft live in den Bahnhof und rennt
//     herum, die Bahnhofsuhr zählt bis zur Zugankunft herunter.
//  2. Der Zug fährt von rechts ein und hält (sichtbar sind so viele Waggons, wie in die Breite passen).
//  3. Zufällig ausgewählte Fahrgäste springen in die sichtbaren Waggons, die übrigen laufen rechts
//     aus dem Bild, um "dahinter" einzusteigen.
//  4. Abfahrt: die Kamera fährt mit (der Bahnhof zieht nach rechts weg), danach rollt der Zug nach
//     links durch, bis alle Waggons durch sind.
// Im Leerlauf läuft keine Render-Schleife, die Leinwand ist leer und transparent.
import { buildAvatar, releaseAvatar, drawFigure } from './avatar-render.js';
import { drawScenery, drawGround, drawWire, drawTrackside, drawClock, clockPos, setStationName, THEMES } from './countries.js';
import { makeVehicle, layoutVehicle, drawHelmet, PASSENGER_SCALE } from './vehicles.js';
import { resolveScene } from '../shared/scenes.js';
import { makeCanvas, clamp01, easeInOut, lerp, outlinedText, rr, fs, OUTLINE, UI_FONT, THAI_FONT } from './gfx.js';

const H = 1080;
const BAND_TOP = 590;
const STOP_X = 60;
const BUBBLES = ['Hallo!', 'Hype!', 'Yay!', '♥', 'Los geht’s!', 'Wuhu!', 'Raid!', 'Hi!'];
const VEHICLE_BUBBLES = { train: ['Choo choo!', 'Zug!'], bus: ['Bus!', 'Einsteigen!'], tuktuk: ['Tuk-Tuk!'], saleng: ['Saleng!'], motorbike: ['Brumm!', 'Helm auf!'] };
const HELMETS = ['#d9483b', '#2f5fae', '#f4f4f0', '#2a2a30', '#f2c230', '#1f8a5a'];
const MUTE = new Proxy({}, { get: () => () => {} });

function nameTag(ctx, name, x, y, color) {
  const text = name.length > 18 ? `${name.slice(0, 17)}…` : name;
  outlinedText(ctx, text, x, y, { size: 22, color: color || '#ffd34d', lw: 6, weight: 900 });
}

/** Füße einer sitzenden Figur aus der Sitzangabe (Schulter-, Hüft- oder Kinnhöhe). */
function seatFeet(av, spec, sc) {
  const m = av.m;
  if (spec.mode === 'hip') return spec.y - m.hipY * sc;
  if (spec.mode === 'chin') return spec.y - (m.headCY + m.headR * m.headF) * sc;
  return spec.y - m.shoulderY * sc;
}

const vehicleCache = new Map();
function vehicleFor(vehicle = 'train', country = 'TH') {
  const key = `${vehicle}/${country}`;
  if (!vehicleCache.has(key)) vehicleCache.set(key, makeVehicle(vehicle, country));
  return vehicleCache.get(key);
}

/** Reisegeschwindigkeit und Dauer des Kameraschwenks (Beschleunigen, dann gleichmäßig). */
export function trainMotion({ n, width, speed, vehicle = 'train', country = 'TH' }) {
  const lay = layoutVehicle(vehicleFor(vehicle, country), n);
  const trainLen = lay.len;
  const panDist = width + 260;
  const passDist = STOP_X + trainLen + 80;
  const v = Math.max(TIMING.cruise * speed, passDist / TIMING.maxPass);
  const ta = TIMING.accel / speed;
  const accelDist = (v * ta) / 2;
  const panTime = accelDist >= panDist ? Math.sqrt((2 * panDist * ta) / v) : ta + (panDist - accelDist) / v;
  return { v, ta, panDist, panTime, accelDist, passDist, trainLen };
}

/** Sitzplätze, die beim Halt vollständig im Bild stehen (höchstens n). */
export function visibleWagons({ n, width, vehicle = 'train', country = 'TH' }) {
  const lay = layoutVehicle(vehicleFor(vehicle, country), n);
  let nv = 0;
  for (const s of lay.seats) {
    const u = lay.units[s.unit];
    if (STOP_X + u.x + u.len <= width - 4) nv++;
  }
  return Math.min(nv, n);
}

/** Dauer der Fahrt ab Ende des Countdowns (Einfahrt, Einsteigen, Abfahrt, Durchfahrt) in Sekunden. */
export function estimateRide({ n, width = 1920, speed = 1, vehicle = 'train', country = 'TH' }) {
  if (vehicle === 'random' || country === 'random') { vehicle = 'train'; country = 'TH'; }
  const nv = visibleWagons({ n, width, vehicle, country });
  const board = (width * 0.6) / (TIMING.walkSpeed * speed) + Math.min(TIMING.boardSpread, nv * TIMING.boardStagger) / speed + TIMING.jump / speed;
  const leave = n > nv ? width / (TIMING.leaveSpeed * speed) + TIMING.leaveSpread / speed : 0;
  const m = trainMotion({ n, width, speed, vehicle, country });
  return (TIMING.arrive + TIMING.settle) / speed + Math.max(n ? board : 3.5 / speed, leave) + (TIMING.afterBoard + TIMING.departWait) / speed + m.panTime + m.passDist / m.v + 1;
}

// Zeitplan in Sekunden bzw. Pixel/Sekunde bei Geschwindigkeit 1.0 (Einstellung teilt die Zeiten)
export const TIMING = {
  preCountdown: 9,      // Vorphase ohne Live-Erfassung (Test/Warteschlange)
  arrive: 8.5,          // Einfahrt bis zum Halt
  settle: 0.9,          // Halt, Druckluft, bevor das Einsteigen beginnt
  walkSpeed: 430,       // Laufgeschwindigkeit zum Waggon
  boardStagger: 0.18,   // Abstand zwischen zwei Einsteigenden
  boardSpread: 1.8,     // maximale Staffelung bei vielen Einsteigenden
  jump: 0.55,           // Sprung in den Waggon
  leaveSpeed: 450,      // "hinten einsteigen": Laufen aus dem Bild
  leaveSpread: 1.6,
  afterBoard: 0.6,      // kurze Ruhe nach dem Einsteigen
  stationWalk: 180,     // Herumlaufen im Bahnhof während der Erfassung
  departWait: 3.2,      // Pfiff, Horn, Anfahren
  accel: 4.5,           // Beschleunigung bis Reisegeschwindigkeit
  cruise: 300,          // Reisegeschwindigkeit (px/s)
  maxPass: 55,          // Durchfahrt höchstens so lange (sehr große Raids fahren etwas schneller)
};

const rnd = (a, b) => a + Math.random() * (b - a);

export class BandDirector {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.settings = { animation: {}, audio: {} };
    this.st = null;
    this._raf = 0;
    this.debugTime = null;
  }

  setSettings(s) {
    this.settings = s;
    this.audio.configure(s.audio || {});
    const a = s.animation || {};
    setStationName(a.stationNameEn || 'RAID JUNCTION');
  }

  /** Land und Fahrzeug für einen Raid (vom Server festgelegt, sonst aus den Einstellungen). */
  _scene(raid) {
    const a = this.settings.animation || {};
    const sc = raid.scene && raid.scene.vehicle ? raid.scene : resolveScene(a.country || 'TH', a.vehicle || 'train');
    return resolveScene(sc.country, sc.vehicle);
  }

  get busy() { return !!this.st; }
  get playing() { return !!this.st?.playing; }
  get gatherId() { return this.st && !this.st.playing ? this.st.raid.id : null; }

  // ------------------------------------------------------------------------------------------
  // Öffentliche Steuerung
  // ------------------------------------------------------------------------------------------

  /** Startet die Sammelphase (nur wenn gerade nichts läuft). */
  gather(raid, remainingMs, participants = [], script = null) {
    if (this.st) return false;
    const st = this._create(raid);
    const remain = Math.max(0, remainingMs / 1000);
    st.countTotal = Math.max(remain, 1);
    st.countEnd = remain;
    participants.forEach((p, i) => this._join(st, p, i * 0.12, true));
    st.script = script ? [...script].sort((x, y) => x.t - y.t) : null;
    this._start(st);
    this.setAnnouncement(raid.id, raid.announce);
    return true;
  }

  join(id, p) {
    const st = this.st;
    if (!st || st.raid.id !== id || st.boardSched) return;
    this._join(st, p, 0, false);
  }

  /** URL der Bahnhofsdurchsage für diesen Raid (wird vorab geladen). */
  setAnnouncement(id, url) {
    const st = this.st;
    if (!st || st.raid.id !== id || !url || st.announceUrl) return;
    st.announceUrl = url;
    this.audio.preload(url);
  }

  cancelGather(id) {
    const st = this.st;
    if (st && st.raid.id === id && !st.playing) st.fadeOutAt = st.t;
  }

  /** Spielt den Raid ab. Gibt { duration (s), done } zurück. */
  play(raid) {
    let st = this.st;
    if (!st || st.raid.id !== raid.id || st.playing) {
      this.stop();
      st = this._create(raid);
      // Kurze Vorphase (z. B. bei Test-Raids oder Raids aus der Warteschlange); mit Durchsage etwas länger
      const pre = Math.max(TIMING.preCountdown / (this.settings.animation?.speed || 1), raid.announce ? 12 : 0);
      st.countTotal = pre;
      st.countEnd = pre;
      const n = raid.participants.length;
      const spread = Math.min(2.6, 0.07 * n);
      raid.participants.forEach((p, i) => this._join(st, p, (i / Math.max(1, n)) * spread, false));
      this._start(st);
      this.setAnnouncement(raid.id, raid.announce);
    } else {
      this.setAnnouncement(raid.id, raid.announce);
      // Teilnehmer ergänzen, die ggf. noch nicht im Bahnhof sind
      const have = new Set(st.figs.map((f) => f.p.id));
      raid.participants.forEach((p) => { if (!have.has(p.id)) this._join(st, p, 0, false); });
      st.countEnd = Math.min(st.countEnd, st.t + 0.6);
      st.script = null;
    }
    st.raid = { ...st.raid, ...raid };
    st.playing = true;
    st.fadeOutAt = null;
    this._setupTrain(st);
    st.done = new Promise((resolve) => { st.resolve = resolve; });
    const duration = this._estimate(st) - st.t;
    if (this.debugTime == null) {
      clearTimeout(st.fallback);
      st.fallback = setTimeout(() => this._finish(st), (duration + 5) * 1000);
    }
    return { duration, done: st.done };
  }

  stop() {
    if (this.st) this._finish(this.st, true);
  }

  // ------------------------------------------------------------------------------------------
  _create(raid) {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(180, window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = vh / H;
    const LW = vw / s;
    const k = s * dpr;
    this.canvas.width = Math.round(vw * dpr);
    this.canvas.height = Math.round(vh * dpr);
    const a = this.settings.animation || {};
    const layer = makeCanvas(LW * k, (H - BAND_TOP) * k);
    const lctx = layer.getContext('2d');
    lctx.scale(k, k);
    lctx.translate(0, -BAND_TOP);
    const scene = this._scene(raid);
    const V = vehicleFor(scene.vehicle, scene.country);
    drawScenery(lctx, LW, scene.country, V.ground);
    return {
      raid, LW, k, layer, scene, V, country: scene.country,
      speed: a.speed || 1,
      showNames: a.showParticipantNames !== false,
      showLeader: a.showLeaderName !== false,
      backdrop: a.background !== 'transparent',
      figs: [], bubbles: [], smoke: [], smokeAcc: 0,
      t: 0, last: 0, t0: 0,
      playing: false, events: new Set(),
      camX: 0, trainX: LW + 120, trainDist: 0, lastTrainWorld: null,
      countTotal: 1, countEnd: 1,
      fadeOutAt: null,
      au: this.audio,
    };
  }

  _start(st) {
    this.st = st;
    st.t0 = performance.now();
    st.last = st.t0;
    this.audio.startAmbience();
    this.canvas.style.opacity = '1';
    const loop = (now) => {
      if (this.st !== st) return;
      this._frame(st, now);
      if (this.st === st) this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  _join(st, p, delay, already) {
    if (st.figs.some((f) => f.p.id === p.id)) return;
    const scale = this._figScale(st.figs.length + 1);
    const av = buildAvatar(p.avatar || {}, Math.max(1, PASSENGER_SCALE * st.k), { chibi: true, back: false });
    const fromLeft = Math.random() < 0.5;
    const tx = rnd(70, st.LW - 70);
    const f = {
      p, av, scale,
      x: already ? tx : (fromLeft ? -70 : st.LW + 70),
      y: st.V.waitY + rnd(-5, 7),
      tx,
      state: already ? 'idle' : 'enter',
      t0: st.t + delay,
      joinT: st.t + delay,
      facing: fromLeft ? 1 : -1,
      phase: Math.random() * 10,
      walk: 0,
      speed: rnd(0.8, 1.3) * TIMING.stationWalk * (this.settings.animation?.speed || 1),
      nextMove: st.t + delay + rnd(0.6, 2.4),
      joinRank: (st.joinCount = (st.joinCount || 0) + 1),
      action: null,
      actionT: 0,
    };
    st.figs.push(f);
    st.figs.sort((f1, f2) => f1.y - f2.y);
  }

  _figScale(n) {
    return PASSENGER_SCALE * (n > 60 ? 0.82 : n > 30 ? 0.9 : 1);
  }

  _setupTrain(st) {
    const N = st.raid.participants.length;
    st.N = N;
    st.L = layoutVehicle(st.V, N);
    st.trainLen = st.L.len;
    st.seatOcc = new Array(st.L.seats.length).fill(null);
    st.leaderAv ||= buildAvatar(st.raid.leader?.avatar || {}, 1.42 * st.k * 1.05, { chibi: true, back: false });
    st.helmetOf = (i) => HELMETS[(i * 7 + 3) % HELMETS.length];
    const sp = st.speed;
    st.T = {};
    st.T.arr0 = st.countEnd;
    st.T.arr1 = st.T.arr0 + TIMING.arrive / sp;
    st.T.board0 = st.T.arr1 + TIMING.settle / sp;
  }

  /** Grobe Gesamtdauer (für die Sicherheits-Zeitüberschreitung des Servers). */
  _estimate(st) {
    return st.T.arr0 + estimateRide({ n: st.N, width: st.LW, speed: st.speed, vehicle: st.V.id, country: st.country });
  }

  _motion(st) {
    return trainMotion({ n: st.N, width: st.LW, speed: st.speed, vehicle: st.V.id, country: st.country });
  }

  _visibleWagons(st) {
    return visibleWagons({ n: st.N, width: st.LW, vehicle: st.V.id, country: st.country });
  }

  // ------------------------------------------------------------------------------------------
  _finish(st, aborted = false) {
    if (this.st !== st) return;
    this.st = null;
    cancelAnimationFrame(this._raf);
    clearTimeout(st.fallback);
    this.audio.stopAll();
    for (const f of st.figs) releaseAvatar(f.av);
    releaseAvatar(st.leaderAv);
    st.layer.width = 0;
    st.layer.height = 0;
    st.figs.length = 0;
    st.smoke.length = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.canvas.width = 1;
    this.canvas.height = 1;
    st.resolve?.({ aborted });
  }

  _frame(st, now) {
    if (this.debugTime != null) {
      if (!st.debugDone) {
        st.debugDone = true;
        st.au = MUTE;
        const target = this.debugTime;
        for (let tt = 1 / 30; tt <= target && this.st === st; tt += 1 / 30) this._step(st, tt, 1 / 30);
        clearTimeout(st.fallback);
      }
      if (this.st === st) this._draw(st);
      return;
    }
    const t = (now - st.t0) / 1000;
    const dt = Math.min(0.05, (now - st.last) / 1000);
    st.last = now;
    this._step(st, t, dt);
    if (this.st === st) this._draw(st);
  }

  // ------------------------------------------------------------------------------------------
  _step(st, t, dt) {
    st.t = t;
    const au = st.au;
    const once = (key, fn) => { if (!st.events.has(key)) { st.events.add(key); fn(); } };

    // Skript (Demo/Test): geplante Beitritte und Start der Wiedergabe
    if (st.script) {
      while (st.script.length && st.script[0].t <= t) {
        const ev = st.script.shift();
        if (ev.p) this._join(st, ev.p, 0, false);
        if (ev.play) { this.play(ev.play); break; }
      }
    }

    // Ende der Sammelphase ohne Wiedergabe (abgebrochen oder Server weg)
    if (!st.playing && (st.fadeOutAt != null || t > st.countEnd + 30)) {
      st.fadeOutAt ??= t;
      if (t > st.fadeOutAt + 0.6) { this._finish(st, true); return; }
    }

    // Bahnhofsdurchsage: so starten, dass sie kurz vor der Einfahrt endet (sonst nur der Gong)
    const secsLeft = st.countEnd - t;
    if (!st.events.has('announce') && secsLeft > 0) {
      const len = st.announceUrl && st.V.id === 'train' ? au.announcementLength?.(st.announceUrl) : null;
      if (len != null && secsLeft <= len + 2) once('announce', () => au.announce(st.announceUrl));
      else if (secsLeft < 3.2) once('announce', () => au.gong());
    }

    if (st.playing) this._stepTrain(st, t, dt);
    this._stepFigures(st, t, dt);
    this._stepSmoke(st, t, dt);
    st.bubbles = st.bubbles.filter((b) => t < b.t0 + b.dur && (b.fig.state === 'idle' || b.fig.state === 'run'));
  }

  _stepTrain(st, t, dt) {
    const T = st.T;
    const sp = st.speed;
    const au = st.au;
    const once = (key, fn) => { if (!st.events.has(key)) { st.events.add(key); fn(); } };
    let throttle = 0.15;
    let worldSpeed = 0; // Geschwindigkeit des Zuges relativ zum Gleis (für Räder & Geräusche)

    if (t < T.arr0) {
      st.trainX = st.LW + 120;
    } else if (t < T.arr1) {
      once('arrive', () => st.V.sound.arrive(au));
      const u = (t - T.arr0) / (T.arr1 - T.arr0);
      const D = st.LW + 120 - STOP_X;
      st.trainX = STOP_X + D * (1 - u) ** 2;
      worldSpeed = (2 * D * (1 - u)) / (T.arr1 - T.arr0);
      throttle = 0.25;
    } else {
      once('hiss', () => st.V.sound.stop(au));
      st.trainX = STOP_X;
    }

    if (t >= T.board0 && !st.boardSched) this._scheduleBoarding(st, t);

    if (st.boardSched) {
      if (t > T.board1) once('whistle', () => st.V.sound.board(au));
      if (t > T.pan0 - 1.6) once('hornGo', () => st.V.sound.depart(au));
      if (t >= T.pan0 && t < T.pan1) {
        const m = st.mot;
        const tt = t - T.pan0;
        const d = tt < m.ta ? (m.v * tt * tt) / (2 * m.ta) : m.accelDist + m.v * (tt - m.ta);
        st.camX = -Math.min(m.panDist, d);
        worldSpeed = tt < m.ta ? (m.v * tt) / m.ta : m.v;
        throttle = tt < m.ta ? 0.55 + 0.4 * (tt / m.ta) : 0.7;
      } else if (t >= T.pan1) {
        st.camX = -st.panDist;
        st.trainX = STOP_X - st.passV * (t - T.pan1);
        worldSpeed = st.passV;
        throttle = 0.7;
        if (st.trainX + st.trainLen < -60 && st.endAt == null) st.endAt = t;
      }
    }
    if (st.endAt != null && t > st.endAt + 0.5) { this._finish(st); return; }

    st.worldSpeed = worldSpeed;
    st.trainDist += worldSpeed * dt;
    void throttle;
    if (st.V.sound.rails) au.rails(worldSpeed * dt, worldSpeed);
  }

  _scheduleBoarding(st, t) {
    const sp = st.speed;
    st.boardSched = true;
    const figs = st.figs;
    // Zufällige Reihenfolge – jedes Mal neu
    const order = [...figs];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const nv = this._visibleWagons(st);
    const boarders = order.slice(0, nv).sort((f1, f2) => f1.x - f2.x);
    const others = order.slice(nv);
    const wagonCenter = (i) => STOP_X + st.L.seats[i].x;
    let end = t;
    const rank = boarders.map((f, i) => i).sort(() => Math.random() - 0.5);
    boarders.forEach((f, i) => {
      f.wagon = i;
      f.tx = wagonCenter(i);
      f.state = 'toWagon';
      f.t0 = t + rank[i] * Math.min(TIMING.boardStagger, TIMING.boardSpread / Math.max(1, nv)) / sp;
      f.speed = TIMING.walkSpeed * sp * rnd(0.9, 1.15);
      f.x0 = f.x;
      f.jump0 = f.t0 + Math.abs(f.tx - f.x) / f.speed;
      f.jump1 = f.jump0 + TIMING.jump / sp;
      end = Math.max(end, f.jump1);
    });
    others.forEach((f, j) => {
      f.wagon = nv + j;
      st.seatOcc[f.wagon] = { fig: f, seatedAt: -1 };
      f.state = 'leave';
      f.t0 = t + (0.4 + j * Math.min(0.35, TIMING.leaveSpread / Math.max(1, others.length))) / sp;
      f.speed = rnd(0.9, 1.2) * TIMING.leaveSpeed * sp;
      f.x0 = f.x;
      f.leaveEnd = f.t0 + (st.LW + 90 - f.x) / f.speed;
      end = Math.max(end, f.leaveEnd);
    });
    if (!figs.length) end = t + 3.5 / sp; // niemand da: kurzer ratloser Moment
    const T = st.T;
    T.board1 = end + TIMING.afterBoard / sp;
    T.pan0 = T.board1 + TIMING.departWait / sp;
    st.mot = this._motion(st);
    T.pan1 = T.pan0 + st.mot.panTime;
    st.panDist = st.mot.panDist;
    st.passV = st.mot.v;
  }

  _stepFigures(st, t, dt) {
    const T = st.T || {};
    const trainComing = st.playing && t > T.arr0 - 0.3;
    const sp = st.speed;
    for (const f of st.figs) {
      if (f.state === 'gone' || f.state === 'seated') continue;
      if (t < f.t0 && (f.state === 'enter' || f.state === 'toWagon' || f.state === 'leave')) { f.moving = false; continue; }
      switch (f.state) {
        case 'enter':
        case 'run': {
          const d = f.tx - f.x;
          const stepLen = f.speed * dt;
          f.facing = d >= 0 ? 1 : -1;
          f.moving = true;
          if (Math.abs(d) <= stepLen) {
            f.x = f.tx;
            f.state = 'idle';
            f.moving = false;
            f.nextMove = t + rnd(0.5, 2.2);
          } else {
            f.x += Math.sign(d) * stepLen;
            f.walk += stepLen * 0.16;
          }
          break;
        }
        case 'idle':
          f.moving = false;
          if (trainComing) {
            f.facing = 1;
            if (!f.action && Math.random() < dt * 0.8) { f.action = Math.random() < 0.5 ? 'wave' : 'hop'; f.actionT = t; f.actionDur = f.action === 'wave' ? 1.3 : 0.5; }
          } else if (t > f.nextMove && !f.action) {
            const r = Math.random();
            if (r < 0.55) {
              // herumrennen
              f.tx = Math.min(st.LW - 60, Math.max(60, f.x + rnd(-420, 420)));
              f.state = 'run';
              f.speed = rnd(0.65, 1.15) * TIMING.stationWalk * st.speed;
            } else {
              f.action = r < 0.7 ? 'hop' : r < 0.85 ? 'wave' : 'chat';
              f.actionT = t;
              f.actionDur = f.action === 'hop' ? 0.5 : f.action === 'wave' ? 1.3 : 1.6;
              if (f.action === 'chat' && st.bubbles.length < Math.max(2, st.figs.length / 6)) {
                const pool = BUBBLES.concat(VEHICLE_BUBBLES[st.V.id] || []);
                st.bubbles.push({ fig: f, text: pool[Math.floor(Math.random() * pool.length)], t0: t, dur: 1.6 });
              }
              f.nextMove = t + f.actionDur + rnd(0.4, 1.8);
            }
          }
          if (f.action && t > f.actionT + f.actionDur) f.action = null;
          break;
        case 'toWagon':
          f.action = null;
          if (t < f.jump0) {
            const d = f.tx - f.x;
            const stepLen = f.speed * dt;
            f.facing = d >= 0 ? 1 : -1;
            f.moving = Math.abs(d) > 0.5;
            if (Math.abs(d) <= stepLen) f.x = f.tx; else { f.x += Math.sign(d) * stepLen; f.walk += stepLen * 0.16; }
          } else {
            f.x = f.tx;
            f.state = 'jump';
            st.au.pop();
          }
          break;
        case 'jump':
          if (t >= f.jump1) {
            f.state = 'seated';
            st.seatOcc[f.wagon] = { fig: f, seatedAt: t };
          }
          break;
        case 'leave':
          f.facing = 1;
          f.moving = true;
          f.x += f.speed * dt;
          f.walk += f.speed * dt * 0.16;
          if (f.x > st.LW + 80) f.state = 'gone';
          break;
        default:
      }
      if (f.moving && Math.sin(f.walk) > 0.96) st.au.step();
    }
    void sp;
  }

  _stepSmoke(st, t, dt) {
    if (st.playing && st.L && st.endAt == null && st.trainX < st.LW + 40) {
      const moving = (st.worldSpeed || 0) > 5;
      for (const u of st.L.units) {
        const ux = st.trainX + u.x;
        if (ux > st.LW + 40) break;
        if (ux + u.len < -60) continue;
        const ex = st.V.exhaust(u);
        if (!ex) continue;
        const big = ex.kind === 'diesel';
        u.smokeAcc = (u.smokeAcc || 0) + (big ? (moving ? 14 : 5) : moving ? 3 : 1.2) * (ex.kind === 'tiny' ? 0.6 : 1) * dt;
        while (u.smokeAcc > 1) {
          u.smokeAcc -= 1;
          if (st.smoke.length >= 80) continue;
          if (big) st.smoke.push({ x: ux + ex.dx + rnd(-4, 4), y: ex.y, vx: rnd(10, 30), vy: rnd(-70, -45), r: 6, gr: rnd(18, 28), life: 0, max: rnd(1.1, 1.7), c: moving ? 150 : 175, a: 0.75 });
          else st.smoke.push({ x: ux + ex.dx, y: ex.y + rnd(-2, 2), vx: rnd(30, 60), vy: rnd(-22, -10), r: 3, gr: rnd(8, 14), life: 0, max: rnd(0.6, 1.0), c: 190, a: 0.4 });
        }
      }
    }
    // Während des Kameraschwenks driftet der Rauch mit der Landschaft nach rechts
    const drift = st.T && st.boardSched && st.t >= st.T.pan0 && st.t < st.T.pan1 ? st.worldSpeed : 0;
    for (const s of st.smoke) {
      s.life += dt;
      s.x += (s.vx + drift) * dt;
      s.y += s.vy * dt;
      s.r += s.gr * dt;
    }
    st.smoke = st.smoke.filter((s) => s.life < s.max);
  }

  // ------------------------------------------------------------------------------------------
  _draw(st) {
    const ctx = this.ctx;
    const { LW, k, t } = st;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    let alpha = clamp01(t / 0.5);
    if (st.fadeOutAt != null) alpha = Math.min(alpha, 1 - clamp01((t - st.fadeOutAt) / 0.6));
    if (st.endAt != null) alpha = Math.min(alpha, 1 - clamp01((t - st.endAt) / 0.5));
    ctx.globalAlpha = easeInOut(alpha);
    const slide = (1 - ctx.globalAlpha) * 40;
    ctx.translate(0, slide);

    if (st.backdrop) {
      const glow = (THEMES[st.country] || THEMES.TH).glow;
      const g = ctx.createLinearGradient(0, BAND_TOP + 60, 0, H);
      g.addColorStop(0, glow[0]);
      g.addColorStop(0.5, glow[1]);
      g.addColorStop(1, glow[2]);
      ctx.fillStyle = g;
      ctx.fillRect(0, BAND_TOP + 60, LW, H - BAND_TOP - 60);
    }

    const camX = st.camX;
    // Landschaft hinter dem Bahnhof (Weltkoordinaten < 0)
    if (camX < 0) {
      for (let i = 0; i < 14; i++) {
        const wx = -200 - i * 360;
        const sx = wx - camX;
        if (sx > -150 && sx < LW + 150) drawTrackside(ctx, sx, i, st.country, st.V.ground);
      }
    }
    // Bahnhof
    if (-camX < LW) ctx.drawImage(st.layer, -camX, BAND_TOP, LW, H - BAND_TOP);

    drawGround(ctx, LW, -camX, st.country, st.V.ground);
    if (st.V.wire) drawWire(ctx, LW);

    // Wartende: auf dem Bahnsteig hinter dem Zug bzw. auf dem Gehweg vor der Straße
    const tags = [];
    const waiting = () => {
      for (const f of st.figs) {
        if (f.state === 'gone' || f.state === 'seated' || f.state === 'jump') continue;
        if (t < f.t0 && f.state === 'enter') continue;
        this._drawStationFig(ctx, st, f, tags);
      }
    };
    if (!st.V.waitFront) waiting();

    // Countdown-Uhr und Aufruf
    const clockX = -camX;
    if (clockX < LW) {
      ctx.save();
      ctx.translate(clockX, 0);
      const left = Math.max(0, st.countEnd - t);
      drawClock(ctx, LW, left / st.countTotal, Math.ceil(left - 0.001), t, { country: st.country, ground: st.V.ground, labels: st.V.labels.clock });
      if (!st.playing || t < (st.T?.arr0 ?? 0)) this._drawCallout(ctx, st);
      ctx.restore();
    }

    // Zug
    st.banner = null;
    if (st.playing) this._drawTrain(ctx, st, tags);
    if (st.V.waitFront) {
      waiting();
      // Einsteigende springen von vorne auf das Fahrzeug
      for (const f of st.figs) if (f.state === 'jump') this._drawJumper(ctx, st, f, tags);
    }

    this._drawSmoke(ctx, st);
    this._drawBubbles(ctx, st);
    this._drawTags(ctx, st, tags);
    if (st.banner) this._drawBanner(ctx, st);
    ctx.globalAlpha = 1;
  }

  _drawCallout(ctx, st) {
    const name = st.raid.leader?.name || 'Raid';
    const n = st.figs.length;
    const x = st.LW * 0.5;
    const y = BAND_TOP + 120;
    outlinedText(ctx, `${name} raidet!`, x, y, { size: 30, color: '#ffd34d', lw: 7, weight: 900 });
    outlinedText(ctx, 'Schreib in den Chat, um mitzufahren!', x, y + 30, { size: 20, color: '#ffffff', lw: 5, weight: 800 });
    outlinedText(ctx, `${n} ${n === 1 ? 'Fahrgast' : 'Fahrgäste'} ${st.V.labels.place}`, x, y + 56, { size: 17, color: '#bff0c8', lw: 4, weight: 800 });
  }

  _figPose(st, f) {
    const t = st.t;
    const pose = { x: f.x - st.camX, y: f.y, scale: f.scale, facing: f.facing, waveT: t + f.phase, bob: Math.sin(t * 2.4 + f.phase) * 0.8 };
    if (f.moving) {
      pose.walk = f.walk;
      pose.bob = -Math.abs(Math.sin(f.walk)) * 3;
    }
    if (f.state === 'enter' || f.state === 'run' || f.state === 'leave' || f.state === 'toWagon') return pose;
    if (f.action === 'wave') pose.wave = clamp01(Math.min((t - f.actionT) * 4, (f.actionDur - (t - f.actionT)) * 4));
    if (f.action === 'hop') {
      const u = clamp01((t - f.actionT) / f.actionDur);
      pose.y -= Math.sin(u * Math.PI) * 18;
      pose.bothUp = st.playing;
    }
    return pose;
  }

  _drawStationFig(ctx, st, f, tags) {
    const pose = this._figPose(st, f);
    ctx.fillStyle = 'rgba(60,40,30,0.2)';
    ctx.beginPath(); ctx.ellipse(pose.x, f.y + 1, 15 * f.scale, 4 * f.scale, 0, 0, Math.PI * 2); ctx.fill();
    drawFigure(ctx, f.av, pose);
    // Bei großen Raids nur die zuletzt eingetroffenen Fahrgäste beschriften (sonst unlesbar)
    const many = st.figs.length > 30;
    const recent = !many || (st.t - f.joinT < 4 && f.joinRank >= st.joinCount - 6);
    const showName = st.showNames && (st.boardSched ? !many || f.state === 'toWagon' : recent);
    if (showName) tags.push({ name: f.p.name, color: f.p.color, x: pose.x, y: pose.y + (f.av.m.top - 12) * f.scale, movable: true });
  }

  _drawTrain(ctx, st, tags) {
    const t = st.t;
    const x0 = st.trainX;
    const V = st.V;
    const rot = st.trainDist / 13;
    const n = st.N;
    for (const u of st.L.units) {
      const x = x0 + u.x;
      if (x > st.LW + 40) break;
      if (x + u.len < -40) continue;
      const seat = u.seats.length ? (c, j) => this._drawSeat(c, st, u, j, x, tags) : null;
      let driver = null;
      // Nur die erste Einheit fährt der Raidleader; die übrigen fahren Zuschauer (Sitzplatz)
      if (u.driver && u.index === 0 && st.leaderAv) driver = (c) => this._drawDriver(c, st, u, st.leaderAv, x);
      V.draw(ctx, x, u, { rot, seat, driver, t });
    }
    if (n === 0 && st.boardSched && t < st.T.board1 && st.banner) {
      this._bubble(ctx, st.banner.x + 60, st.banner.y - 50, 'Hallo …? 👀', 1);
    }
  }

  /** Fahrer einer Einheit (erste Einheit: Raidleader, winkt). */
  _drawDriver(ctx, st, u, av, x) {
    const t = st.t;
    const d = u.driver;
    const lead = u.index === 0;
    const sc = d.scale || PASSENGER_SCALE;
    const fx = x + d.dx;
    const feetY = seatFeet(av, d, sc) + Math.sin(t * (d.bob || 3) + u.index) * 1.5;
    ctx.save();
    if (d.clip) { ctx.beginPath(); ctx.rect(x - 400, 0, u.len + 800, d.clip); ctx.clip(); }
    drawFigure(ctx, av, { x: fx, y: feetY, scale: sc, facing: 1, noLegs: true, wave: lead ? 1 : 0, waveT: t + u.index });
    ctx.restore();
    if (st.V.helmets) drawHelmet(ctx, av, fx, feetY, sc, lead ? '#2a2a30' : st.helmetOf(u.index + 50));
    if (lead) st.banner = { x: fx, y: feetY + (av.m.headCY - av.m.headR * av.m.headF) * sc, x0: x };
  }

  /** Fahrgast auf Sitz j der Einheit u (sitzend oder gerade hineinspringend). */
  _drawSeat(ctx, st, u, j, x, tags) {
    const t = st.t;
    const gi = u.seat0 + j;
    const spec = u.seats[j];
    const occ = st.seatOcc[gi];
    if (st.V.jumpInside) {
      const jumper = st.figs.find((f) => f.state === 'jump' && f.wagon === gi);
      if (jumper) this._drawJumper(ctx, st, jumper, tags);
    }
    if (!occ) return;
    const f = occ.fig;
    const sc = spec.scale || PASSENGER_SCALE;
    const settle = occ.seatedAt >= 0 ? clamp01((t - occ.seatedAt) / 0.25) : 1;
    const bob = Math.sin(t * 7 + gi * 1.7) * 1.2;
    const sx = x + spec.dx;
    const base = seatFeet(f.av, spec, sc);
    const feetY = base + bob + (1 - settle) * -8;
    ctx.save();
    if (spec.clip) { ctx.beginPath(); ctx.rect(x - 400, 0, u.len + 800, spec.clip); ctx.clip(); }
    const wave = !spec.driverSeat && (gi + Math.floor(t / 2.5)) % 4 === 0 ? 1 : 0; // Fahrer behalten die Hände am Lenker
    drawFigure(ctx, f.av, { x: sx, y: feetY, scale: sc, facing: 1, noLegs: true, wave, waveT: t + gi });
    ctx.restore();
    if (st.V.helmets) drawHelmet(ctx, f.av, sx, feetY, sc, st.helmetOf(gi));
    if (st.showNames) tags.push({ name: f.p.name, color: f.p.color, x: sx, y: base + f.av.m.top * sc - 12 });
  }

  _drawJumper(ctx, st, f, tags) {
    const t = st.t;
    const u = clamp01((t - f.jump0) / (f.jump1 - f.jump0));
    const seat = st.L.seats[f.wagon];
    const y0 = st.V.waitY;
    const sc1 = seat.scale || PASSENGER_SCALE;
    const y1 = seatFeet(f.av, seat, sc1);
    const y = lerp(y0, y1, u) - Math.sin(u * Math.PI) * 70;
    const x = f.tx - st.camX;
    drawFigure(ctx, f.av, { x, y, scale: lerp(f.scale, sc1, u), facing: f.facing, bothUp: true, waveT: t });
    if (st.showNames) tags.push({ name: f.p.name, color: f.p.color, x, y: y + (f.av.m.top - 12) * sc1 });
  }

  _drawBanner(ctx, st) {
    const L = this._bannerLayout(ctx, st);
    if (!L) return;
    ctx.save();
    ctx.globalAlpha *= 0.45;
    ctx.fillStyle = '#1d1824';
    ctx.beginPath(); rr(ctx, L.box.x0 - 4, L.box.y0 - 2, L.box.x1 - L.box.x0 + 8, L.box.y1 - L.box.y0 + 4, 14); ctx.fill();
    ctx.restore();
    outlinedText(ctx, L.name, L.lx, L.y, { size: 34, color: '#ffd34d', lw: 7, weight: 900, align: 'left' });
    outlinedText(ctx, L.subtitle, L.lx + L.nw + 12, L.y - 1, { size: 20, color: '#ffffff', lw: 5, weight: 800, align: 'left' });
  }


  /** Rechteck des Raidleader-Banners (Name + Untertitel) in Bildschirmkoordinaten. */
  _bannerLayout(ctx, st) {
    const b = st.banner;
    const n = st.N;
    const name = st.showLeader ? st.raid.leader?.name : null;
    if (!b || !name) return null;
    const subtitle = n === 0 ? (st.V.id === 'train' ? 'ist eingefahren!' : 'ist angekommen!') : `raidet mit ${n} ${n === 1 ? 'Fahrgast' : 'Fahrg\u00e4sten'}!`;
    ctx.font = `900 34px ${UI_FONT}`;
    const nw = ctx.measureText(name).width;
    ctx.font = `800 20px ${UI_FONT}`;
    const sw = ctx.measureText(subtitle).width;
    const lx = Math.max(b.x0 - 20, b.x - nw / 2);
    const y = b.y - 14;
    return { name, subtitle, nw, lx, y, box: { x0: lx - 8, x1: lx + nw + 12 + sw + 8, y0: y - 34, y1: y + 10 } };
  }

  _drawTags(ctx, st, tags) {
    // Namen: Überlappungen vermeiden. Ein Name weicht nach oben aus; findet er keinen freien Platz
    // in der N\u00e4he seiner Figur, wird er in diesem Bild weggelassen statt andere Texte zu \u00fcberdecken.
    const boxes = [];
    const hits = (bx) => boxes.find((o) => bx.x0 < o.x1 && bx.x1 > o.x0 && bx.y0 < o.y1 && bx.y1 > o.y0);
    // Aufruftext in der Sammelphase
    if (st.camX > -st.LW && (!st.playing || st.t < (st.T?.arr0 ?? 0))) {
      const cx = st.LW * 0.5 - st.camX;
      boxes.push({ x0: cx - 250, x1: cx + 250, y0: BAND_TOP + 85, y1: BAND_TOP + 182 });
    }
    // Countdown-Uhr samt Beschriftung
    if (-st.camX < st.LW) {
      const c = clockPos(st.LW, st.V.ground);
      const cx = c.x - st.camX;
      boxes.push({ x0: cx - 95, x1: cx + 95, y0: c.y - c.r - 42, y1: c.y + c.r + 10 });
    }
    // Raidleader-Banner
    const bl = st.banner ? this._bannerLayout(ctx, st) : null;
    if (bl) boxes.push(bl.box);
    ctx.font = `900 22px ${UI_FONT}`;
    tags.sort((a, b) => b.y - a.y);
    for (const tg of tags) {
      const w = Math.min(ctx.measureText(tg.name).width, 230) + 10;
      const y0 = tg.y;
      let bx = null;
      let y = y0;
      for (let i = 0; i < 12; i++) {
        bx = { x0: tg.x - w / 2, x1: tg.x + w / 2, y0: y - 21, y1: y + 5 };
        const hit = hits(bx);
        if (!hit) break;
        y = hit.y0 - 6;
        bx = null;
        if (y0 - y > 95 || y < BAND_TOP + 20) break;
      }
      if (!bx) continue;
      boxes.push(bx);
      nameTag(ctx, tg.name, tg.x, y, tg.color);
    }
  }

  _bubble(ctx, x, y, text, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `800 18px ${THAI_FONT}`;
    const w = ctx.measureText(text).width + 22;
    const h = 32;
    ctx.beginPath(); rr(ctx, x - w / 2, y - h, w, h, 14); fs(ctx, '#ffffff', 2.6);
    ctx.beginPath(); ctx.moveTo(x - 6, y - 1); ctx.lineTo(x - 2, y + 9); ctx.lineTo(x + 6, y - 1); ctx.closePath(); fs(ctx, '#ffffff', 0);
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 2, y + 9); ctx.lineTo(x + 6, y); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  _drawBubbles(ctx, st) {
    for (const b of st.bubbles) {
      const f = b.fig;
      const age = st.t - b.t0;
      const a = clamp01(Math.min(age * 6, (b.dur - age) * 6));
      this._bubble(ctx, f.x - st.camX + 26 * f.scale, f.y + (f.av.m.top - 40) * f.scale, b.text, a);
    }
  }

  _drawSmoke(ctx, st) {
    for (const s of st.smoke) {
      const a = (1 - s.life / s.max) * (s.a ?? 0.75);
      if (a <= 0.02) continue;
      const c = Math.round(s.c);
      ctx.fillStyle = `rgba(${c},${c},${c + 6},${a})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(80,70,90,${a * 0.45})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
