// Klanggestaltung (WebAudio). Alle Geräusche werden live erzeugt und laufen durch einen gemeinsamen
// Bahnhofshall, damit sie im selben "Raum" klingen:
//  * Bahnhofsdurchsage: Dreiklang-Gong + Windows-Sprachausgabe mit Lautsprecher-Klangfarbe und Echo
//  * Dampfpfeife, Schienenstöße pro Drehgestell, leises Bremsquietschen, Druckluft
//  * Pfeife des Fahrdienstleiters, vereinzeltes Vogelzwitschern
//  * kein Motorgeräusch und kein Dauerrauschen
// Im Leerlauf läuft nichts – keine Dauerschleifen.

function makeIR(ctx, seconds, decay, pre = 0.01) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const start = Math.floor(pre * rate);
    for (let i = start; i < len; i++) {
      const t = (i - start) / (len - start);
      d[i] = (Math.random() * 2 - 1) * (1 - t) ** decay;
    }
  }
  return buf;
}

function softClip(amount = 2.5) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
  }
  return curve;
}

export class TrainAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.6;
    this.engine = null;
    this.amb = null;
    this.buffers = new Map();
    this.clackDist = 0;
    this.lastStep = 0;
  }

  configure({ enabled, volume }) {
    this.enabled = !!enabled;
    this.volume = Number.isFinite(volume) ? volume : 0.6;
    if (this.master) this.master.gain.value = this.enabled ? this.volume : 0;
  }

  _ensure() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = this.volume;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3.5;
      this.master.connect(comp).connect(c.destination);
      // Bahnhofshall (offene Halle, ~1,6 s)
      this.reverb = c.createConvolver();
      this.reverb.buffer = makeIR(c, 1.8, 3.2, 0.015);
      this.reverbIn = c.createGain();
      this.reverbIn.gain.value = 0.9;
      this.reverbIn.connect(this.reverb).connect(this.master);
      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  /** Ausgangsknoten mit Direkt- und Hallanteil. */
  _bus(dry = 1, wet = 0.25) {
    const g = this.ctx.createGain();
    g.gain.value = dry;
    g.connect(this.master);
    if (wet > 0) {
      const w = this.ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(this.reverbIn);
    }
    return g;
  }

  _noise({ t = this.now, dur = 0.3, type = 'bandpass', freq = 1000, q = 1, gain = 0.3, attack = 0.005, decay, dest } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (decay ?? dur));
    src.connect(f).connect(g).connect(dest || this._bus(1, 0.2));
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    return { src, f, g };
  }

  _tone(freq, { t = this.now, dur = 0.3, type = 'sine', gain = 0.2, attack = 0.005, release = 0.2, dest } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this._bus(1, 0.2));
    o.start(t); o.stop(t + dur + 0.05);
    return { o, g };
  }

  // ----------------------------------------------------------------------------------- Durchsage
  /** Lädt eine Durchsage vorab (gibt die Dauer in Sekunden zurück oder null). */
  async preload(url) {
    if (!url || !this._ensure()) return null;
    if (this.buffers.has(url)) return this.buffers.get(url).duration;
    try {
      const res = await fetch(url);
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      this.buffers.set(url, buf);
      if (this.buffers.size > 6) this.buffers.delete(this.buffers.keys().next().value);
      return buf.duration;
    } catch {
      return null;
    }
  }

  announcementLength(url) {
    const b = this.buffers.get(url);
    return b ? 2.4 + b.duration : null;
  }

  /** Bahnhofsgong (Dreiklang wie auf vielen Bahnhöfen). */
  gong(t = this.now) {
    if (!this._ensure()) return;
    const bus = this._bus(0.8, 0.6);
    [[659.3, 0], [523.3, 0.62], [392.0, 1.24]].forEach(([f, dt]) => {
      for (const [mul, g, dec] of [[1, 0.16, 2.2], [2.0, 0.05, 1.4], [2.76, 0.035, 0.9], [5.4, 0.012, 0.5]]) {
        this._tone(f * mul, { t: t + dt, dur: dec, gain: g, attack: 0.004, release: dec * 0.95, dest: bus });
      }
    });
  }

  /** Durchsage abspielen: Gong, danach Stimme über "Bahnhofslautsprecher". */
  announce(url) {
    if (!this._ensure()) return;
    const t = this.now + 0.05;
    this.gong(t);
    const buf = this.buffers.get(url);
    if (!buf) { this.preload(url).then(() => { if (this.buffers.has(url)) this._voice(this.buffers.get(url), t + 2.3); }); return; }
    this._voice(buf, t + 2.3);
  }

  _voice(buf, t) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    // Lautsprecher-Klangfarbe: schmalbandig, leicht verzerrt
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320; hp.Q.value = 0.8;
    const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2100; pk.gain.value = 7; pk.Q.value = 1;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 0.7;
    const ws = c.createWaveShaper(); ws.curve = softClip(2.2); ws.oversample = '2x';
    const g = c.createGain(); g.gain.value = 0.85;
    src.connect(hp).connect(pk).connect(lp).connect(ws).connect(g);
    const out = this._bus(0.9, 0.9);
    g.connect(out);
    // zweiter, weiter entfernter Lautsprecher am Bahnsteig
    const delay = c.createDelay(1); delay.delayTime.value = 0.11;
    const dg = c.createGain(); dg.gain.value = 0.32;
    g.connect(delay).connect(dg).connect(out);
    src.start(t);
  }

  // --------------------------------------------------------------------------------- Diesellok
  // Bewusst kein Motorgeräusch (Wunsch des Streamers): Die Methoden bleiben als leere Hüllen bestehen.
  startEngine() {}
  setEngine() {}
  stopEngine() {}

  /** Schienenstöße: metallischer Doppelschlag je Drehgestell. */
  rails(deltaDist, speed) {
    if (!this.ctx || !this.enabled || speed < 25) return;
    this.clackDist += Math.abs(deltaDist);
    const spacing = 180; // ein Waggon
    const bus = this._bus(1, 0.25);
    while (this.clackDist > spacing) {
      this.clackDist -= spacing;
      const t = this.now;
      const gap = Math.min(0.22, 64 / speed);
      const vol = Math.min(0.32, 0.08 + speed / 2200);
      for (const dt of [0, gap]) {
        this._noise({ t: t + dt, dur: 0.07, freq: 2600, q: 6, gain: vol, decay: 0.06, dest: bus });
        this._noise({ t: t + dt, dur: 0.1, freq: 900, q: 3, gain: vol * 0.7, decay: 0.09, dest: bus });
        this._tone(72, { t: t + dt, dur: 0.12, gain: vol * 0.9, release: 0.11, dest: bus });
      }
    }
  }

  /**
   * Dampfpfeife (Dreiklang wie bei klassischen Dampfloks): luftiger, singender Ton mit
   * Druckaufbau am Anfang und absinkender Tonhöhe beim Abklingen.
   * distant = aus der Ferne (gedämpft, viel Hall); delay = Startverzögerung in Sekunden.
   */
  horn(distant = false, len = 1.2, delay = 0) {
    if (!this._ensure()) return;
    const c = this.ctx;
    const t = this.now + delay;
    const bus = distant ? this._bus(0.3, 1.0) : this._bus(0.75, 0.6);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = distant ? 1800 : 6000;
    const env = c.createGain();
    const peak = distant ? 0.5 : 0.85;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak * 0.6, t + 0.05);
    env.gain.exponentialRampToValueAtTime(peak, t + 0.18);
    env.gain.setValueAtTime(peak, t + len);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.45);
    lp.connect(env).connect(bus);
    // gemeinsames, leichtes Vibrato (Dampfdruck schwankt)
    const vib = c.createOscillator(); vib.frequency.value = 5.5;
    const vibAmt = c.createGain(); vibAmt.gain.value = 3;
    vib.connect(vibAmt);
    const stop = t + len + 0.5;
    for (const [f, g] of [[440, 0.11], [523.3, 0.09], [659.3, 0.07]]) {
      // Grundton (sinusartig, "pfeifend")
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 0.88, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.2);
      o.frequency.setValueAtTime(f, t + len);
      o.frequency.exponentialRampToValueAtTime(f * 0.93, t + len + 0.45);
      vibAmt.connect(o.detune);
      const og = c.createGain(); og.gain.value = g;
      o.connect(og).connect(lp);
      // leiser Oberton
      const o2 = c.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f * 2 * 0.88, t);
      o2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.2);
      o2.frequency.setValueAtTime(f * 2, t + len);
      o2.frequency.exponentialRampToValueAtTime(f * 2 * 0.93, t + len + 0.45);
      const og2 = c.createGain(); og2.gain.value = g * 0.18;
      o2.connect(og2).connect(lp);
      // Luftanteil: schmalbandiges Rauschen genau auf der Tonhöhe
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 18;
      const ng = c.createGain(); ng.gain.value = g * 2.2;
      n.connect(bp).connect(ng).connect(lp);
      o.start(t); o2.start(t); n.start(t, Math.random());
      o.stop(stop); o2.stop(stop); n.stop(stop);
    }
    vib.start(t); vib.stop(stop);
    // Dampfzischen beim Öffnen des Ventils
    this._noise({ t, dur: len + 0.4, type: 'highpass', freq: 3000, gain: distant ? 0.008 : 0.025, attack: 0.03, decay: len + 0.4, dest: bus });
  }

  /** Abfahrtssignal: kurz – lang. */
  departureWhistle() {
    this.horn(false, 0.35, 0);
    this.horn(false, 1.3, 0.75);
  }

  /** Bremsquietschen kurz vor dem Halt. */
  brake(dur = 2.2) {
    if (!this._ensure()) return;
    const c = this.ctx;
    const t = this.now;
    const bus = this._bus(0.7, 0.4);
    for (const [f, g] of [[2380, 0.012], [2410, 0.008]]) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + dur);
      const vib = c.createOscillator(); vib.frequency.value = 5 + Math.random() * 4;
      const vg = c.createGain(); vg.gain.value = f * 0.004;
      vib.connect(vg).connect(o.frequency);
      const gn = c.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(g, t + dur * 0.3);
      gn.gain.linearRampToValueAtTime(g * 1.6, t + dur * 0.85);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(bus);
      o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
    }
  }

  /** Druckluft ablassen ("Pschhh") beim Halt und vor der Abfahrt. */
  hiss(gain = 0.08) {
    if (!this._ensure()) return;
    const bus = this._bus(0.9, 0.35);
    this._noise({ dur: 1.6, type: 'highpass', freq: 1800, q: 0.6, gain, attack: 0.03, decay: 1.5, dest: bus });
    this._noise({ dur: 1.2, type: 'bandpass', freq: 5200, q: 1.2, gain: gain * 0.5, attack: 0.02, decay: 1.1, dest: bus });
  }

  /** Trillerpfeife des Fahrdienstleiters. */
  whistle() {
    if (!this._ensure()) return;
    const c = this.ctx;
    const t = this.now;
    const bus = this._bus(0.6, 0.45);
    for (const [dt, len] of [[0, 0.3], [0.45, 1.0]]) {
      const o = c.createOscillator();
      o.frequency.value = 2950;
      const trill = c.createOscillator(); trill.frequency.value = 34;
      const tg = c.createGain(); tg.gain.value = 160;
      trill.connect(tg).connect(o.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.linearRampToValueAtTime(0.05, t + dt + 0.02);
      g.gain.setValueAtTime(0.05, t + dt + len - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + len);
      o.connect(g).connect(bus);
      o.start(t + dt); trill.start(t + dt); o.stop(t + dt + len + 0.05); trill.stop(t + dt + len + 0.05);
    }
  }

  pop() {
    if (!this.ctx || !this.enabled) return;
    // dumpfer Schritt/Sprung auf das Waggonblech
    const t = this.now;
    const bus = this._bus(0.7, 0.2);
    this._tone(110, { t, dur: 0.14, gain: 0.12, release: 0.13, dest: bus });
    this._noise({ t, dur: 0.08, freq: 1400, q: 2, gain: 0.05, decay: 0.07, dest: bus });
  }

  /** Schritte sind bewusst stumm: viele gleichzeitige Schritte ergäben ein Rauschen. */
  step() {}


  // ------------------------------------------------------------------------------------ Umgebung
  /** Dezente Umgebung: nur vereinzeltes Vogelzwitschern – kein Dauerrauschen. */
  startAmbience() {
    if (!this._ensure() || this.amb) return;
    const c = this.ctx;
    const out = c.createGain();
    out.gain.value = 1;
    out.connect(this._bus(1, 0.3));
    this.amb = { out, nodes: [], birdTimer: setInterval(() => this._bird(out), 2600) };
  }

  _bird(out) {
    if (!this.ctx || Math.random() < 0.45) return;
    const t = this.now;
    const base = 2400 + Math.random() * 1600;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
      const o = this.ctx.createOscillator();
      const s = t + i * 0.12;
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * 1.4, s + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.009, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
      o.connect(g).connect(out);
      o.start(s); o.stop(s + 0.1);
    }
  }

  stopAmbience() {
    if (!this.amb) return;
    const a = this.amb;
    this.amb = null;
    clearInterval(a.birdTimer);
    const t = this.now;
    a.out.gain.setTargetAtTime(0, t, 0.5);
    for (const s of a.nodes) { try { s.stop(t + 2.5); } catch { /* egal */ } }
  }

  stopAll() {
    this.stopEngine();
    this.stopAmbience();
  }
}

/** Für die Einstellungsseite: Durchsage einmal probehören. */
export async function playAnnouncement(url, volume = 0.6) {
  const a = new TrainAudio();
  a.configure({ enabled: true, volume });
  const len = await a.preload(url);
  a.announce(url);
  await new Promise((r) => setTimeout(r, ((len || 4) + 3.5) * 1000));
  a.ctx?.close();
}
