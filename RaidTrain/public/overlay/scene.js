// Der thailändische Bahnhof: Himmel, Landschaft mit Chedi und Palmen, Empfangsgebäude im
// Thai-Stil (mehrstufiges Giebeldach mit Chofa), Gleis, Bahnsteig mit gelber Sicherheitslinie,
// Bahnsteigdach mit geschnitzter Holzblende und Ventilatoren, Stationsschild (Thai + Englisch).
// Statische Teile werden einmal pro Raid in Offscreen-Canvas gerendert.
import { OUTLINE, shade, rgba, rr, fs, cel, circle, ellipse, makeCanvas, THAI_FONT, UI_FONT, outlinedText } from './gfx.js';

export const SCENE_H = 1080;
export const RAIL_Y = 722; // Oberkante Schiene (Radaufstandspunkt)
export const EDGE_Y = 742; // Bahnsteigkante
export const CANOPY_H = 112;

const C = {
  skyTop: '#8fd0ee', skyMid: '#c3e6f1', skyLow: '#ffe6b5',
  hillFar: '#9cc3b8', hillNear: '#7fae8f',
  grass: '#8dbf5e', grassDark: '#6f9f47',
  ballast: '#a39783', ballastDark: '#857a68', sleeper: '#6e5440', rail: '#b9bec6', railDark: '#6c7079',
  concrete: '#dccfb5', concreteDark: '#c6b796', tile: '#e6dbc4', yellow: '#f2c230',
  wall: '#f3dca8', wallShade: '#e2c48a', roof: '#c4492f', roofDark: '#9b3522', gold: '#e6b53d', trimGreen: '#2f7d62',
  wood: '#8a5f43', woodDark: '#6e4a33', cream: '#f6efe0', maroon: '#8e2b2b', post: '#2f6b55',
};

/** Pseudozufall, deterministisch (damit die Szene ruhig wirkt). */
function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296);
}

export class Scene {
  /**
   * @param {object} o { width (logisch), pxScale (Gerätepixel pro logischem Pixel), mode: 'scene'|'transparent', stationTh, stationEn }
   */
  constructor(o) {
    this.W = o.width;
    this.k = o.pxScale;
    this.mode = o.mode;
    this.stationTh = o.stationTh;
    this.stationEn = o.stationEn;
    this.full = o.mode !== 'transparent';
    this.fans = [];
    this.props = [];
    this.layoutProps();
    this.back = this._layer((ctx) => this.drawBackground(ctx));
    this.front = this._layer((ctx) => this.drawPlatform(ctx));
    this.top = this.full ? this._layer((ctx) => this.drawCanopy(ctx), CANOPY_H + 120) : null;
  }

  _layer(fn, h = SCENE_H) {
    const c = makeCanvas(this.W * this.k, h * this.k);
    const ctx = c.getContext('2d');
    ctx.scale(this.k, this.k);
    fn(ctx);
    return c;
  }

  release() {
    for (const c of [this.back, this.front, this.top]) if (c) { c.width = 0; c.height = 0; }
  }

  /** Bereich, in dem Fahrgäste stehen dürfen (links/rechts stehen Requisiten). */
  get figureArea() {
    return { x0: this.full ? 190 : 300, x1: this.W - 250, y0: 800, y1: 1045 };
  }

  layoutProps() {
    const W = this.W;
    this.stationMaster = { x: W - 150, y: 830 };
    this.foodCart = { x: W - 120, y: 1010 };
    this.fanXs = [];
    for (let x = 260; x < W - 120; x += 420) this.fanXs.push(x);
  }

  // ---------------------------------------------------------------------------------------
  drawBackground(ctx) {
    const W = this.W;
    if (this.full) {
      // Himmel
      const g = ctx.createLinearGradient(0, 0, 0, 640);
      g.addColorStop(0, C.skyTop);
      g.addColorStop(0.55, C.skyMid);
      g.addColorStop(1, C.skyLow);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, 660);
      // Sonne
      const sg = ctx.createRadialGradient(W * 0.82, 250, 10, W * 0.82, 250, 260);
      sg.addColorStop(0, 'rgba(255,248,220,0.95)');
      sg.addColorStop(0.18, 'rgba(255,236,180,0.7)');
      sg.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, 660);
      // Wolken
      const r = prng(7);
      for (let i = 0; i < Math.ceil(W / 380); i++) this.cloud(ctx, 120 + i * 380 + r() * 120, 170 + r() * 160, 0.7 + r() * 0.6);
      // Berge
      this.hills(ctx, 560, 110, C.hillFar, 3);
      this.chedi(ctx, W * 0.2, 470);
      this.hills(ctx, 610, 70, C.hillNear, 11);
      // Bäume hinter dem Gebäude
      const tr = prng(21);
      for (let x = -40; x < W + 60; x += 120 + tr() * 90) {
        if (tr() < 0.6) this.palm(ctx, x, 640, 0.75 + tr() * 0.5, tr() < 0.5 ? -1 : 1);
        else this.bananaTree(ctx, x, 640, 0.8 + tr() * 0.4);
      }
      // Wiese hinter dem Gleis
      ctx.fillStyle = C.grass;
      ctx.fillRect(0, 630, W, 80);
      ctx.fillStyle = C.grassDark;
      ctx.fillRect(0, 630, W, 6);
      // Empfangsgebäude gegenüber
      const bw = Math.min(760, W * 0.48);
      this.waterTower(ctx, Math.max(120, W * 0.1), 650);
      this.stationBuilding(ctx, W * 0.6 - bw / 2, 650, bw);
      this.tukTuk(ctx, W * 0.6 + bw / 2 + 90, 672);
      this.bougainvillea(ctx, W * 0.6 - bw / 2 - 60, 668, 1);
      this.bougainvillea(ctx, W * 0.6 + bw / 2 + 10, 670, 0.8);
      // Strommasten und Leitungen
      ctx.strokeStyle = 'rgba(40,30,40,0.55)';
      ctx.lineWidth = 1.5;
      const poles = [];
      for (let x = 60; x < W + 200; x += 520) poles.push(x);
      ctx.beginPath();
      for (let i = 0; i < poles.length - 1; i++) {
        for (const dy of [0, 10]) {
          ctx.moveTo(poles[i], 400 + dy);
          ctx.quadraticCurveTo((poles[i] + poles[i + 1]) / 2, 440 + dy, poles[i + 1], 400 + dy);
        }
      }
      ctx.stroke();
      for (const x of poles) {
        ctx.beginPath(); rr(ctx, x - 4, 392, 8, 290, 2); fs(ctx, '#8d8478', 2);
        ctx.beginPath(); rr(ctx, x - 22, 396, 44, 6, 2); fs(ctx, '#6d655c', 1.6);
      }
      // Signalmast (Formsignal, wie sie in Thailand noch verbreitet sind)
      this.semaphore(ctx, W - 70, 700);
    }
    this.track(ctx);
  }

  cloud(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    circle(ctx, -60, 10, 30); circle(ctx, -25, -12, 40); circle(ctx, 20, -20, 46); circle(ctx, 62, 0, 34); circle(ctx, 30, 18, 30); circle(ctx, -20, 20, 28);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(120,150,180,0.55)'; ctx.stroke();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,215,235,0.6)';
    ctx.beginPath(); ctx.ellipse(5, 30, 80, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  hills(ctx, base, amp, color, seed) {
    const r = prng(seed);
    ctx.beginPath();
    ctx.moveTo(0, 700);
    let x = -50;
    ctx.lineTo(x, base);
    while (x < this.W + 100) {
      const nx = x + 160 + r() * 200;
      const peak = base - amp * (0.4 + r() * 0.6);
      ctx.quadraticCurveTo((x + nx) / 2, peak, nx, base - r() * amp * 0.2);
      x = nx;
    }
    ctx.lineTo(this.W + 100, 700);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(OUTLINE, 0.35); ctx.stroke();
  }

  chedi(ctx, x, y) {
    // goldene Pagode (Chedi) auf dem Hügel
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); rr(ctx, -30, -10, 60, 14, 3); fs(ctx, '#f1e4c4', 2);
    ctx.beginPath(); rr(ctx, -22, -22, 44, 14, 3); fs(ctx, '#f1e4c4', 2);
    ctx.beginPath(); ctx.moveTo(-20, -22); ctx.quadraticCurveTo(-20, -55, 0, -58); ctx.quadraticCurveTo(20, -55, 20, -22); ctx.closePath(); fs(ctx, C.gold, 2);
    ctx.beginPath(); ctx.moveTo(-6, -56); ctx.lineTo(0, -110); ctx.lineTo(6, -56); ctx.closePath(); fs(ctx, C.gold, 2);
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-5 + i, -62 - i * 9); ctx.lineTo(5 - i, -62 - i * 9); ctx.strokeStyle = shade(C.gold, -0.3); ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.restore();
  }

  palm(ctx, x, base, s, dir) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s * dir, s);
    // Stamm (gebogen, mit Ringen)
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-4, -120, 22, -230);
    ctx.lineTo(32, -228);
    ctx.quadraticCurveTo(8, -120, 9, 0);
    ctx.closePath();
    cel(ctx, '#9b7a55', { shadeX: 6, lw: 2.4 });
    ctx.strokeStyle = 'rgba(70,45,30,0.45)'; ctx.lineWidth = 1.5;
    for (let t = 0.08; t < 0.95; t += 0.08) {
      const yy = -230 * t;
      const xx = 22 * t * t + 1;
      ctx.beginPath(); ctx.moveTo(xx - 7, yy); ctx.lineTo(xx + 9, yy - 2); ctx.stroke();
    }
    // Wedel
    const top = [27, -232];
    const leaves = [[-2.6, 95], [-2.0, 105], [-1.3, 100], [-0.6, 92], [0.1, 88], [0.7, 96], [-3.2, 80]];
    for (const [a, len] of leaves) {
      ctx.beginPath();
      const ex = top[0] + Math.cos(a) * len;
      const ey = top[1] + Math.sin(a) * len * 0.55 + 35;
      const cx = top[0] + Math.cos(a) * len * 0.5;
      const cy = top[1] + Math.sin(a) * len * 0.5 - 25;
      ctx.moveTo(top[0], top[1]);
      ctx.quadraticCurveTo(cx, cy - 6, ex, ey);
      ctx.quadraticCurveTo(cx, cy + 12, top[0], top[1] + 4);
      cel(ctx, '#4f9a4a', { shadeX: 400, lw: 2 });
      ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.quadraticCurveTo(cx, cy + 3, ex, ey);
      ctx.strokeStyle = '#3a7a3a'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.fillStyle = '#7a5a2e';
    ctx.beginPath(); circle(ctx, top[0] - 6, top[1] + 8, 6); circle(ctx, top[0] + 5, top[1] + 10, 6); circle(ctx, top[0], top[1] + 14, 5.5); ctx.fill();
    ctx.restore();
  }

  bananaTree(ctx, x, base, s) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    ctx.beginPath(); rr(ctx, -6, -110, 12, 110, 5); cel(ctx, '#8fae5a', { shadeX: 2, lw: 2 });
    const leaves = [[-1.0, 1], [1.0, -1], [-0.4, 1], [0.5, -1], [-1.5, 1]];
    for (const [a] of leaves) {
      ctx.save();
      ctx.translate(0, -105);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(18, -40, 6, -95);
      ctx.quadraticCurveTo(-16, -50, 0, 0);
      cel(ctx, '#62a84f', { shadeX: 3, lw: 2 });
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -50, 6, -95); ctx.strokeStyle = '#4a8a3c'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  waterTower(ctx, x, base) {
    ctx.save();
    ctx.translate(x, base);
    ctx.beginPath();
    for (const lx of [-34, 34]) { ctx.moveTo(lx, 0); ctx.lineTo(lx * 0.7, -150); }
    ctx.moveTo(-30, -40); ctx.lineTo(30, -100); ctx.moveTo(30, -40); ctx.lineTo(-30, -100);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = '#7d6a5a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); rr(ctx, -46, -230, 92, 84, 6); cel(ctx, '#7b9aa8', { shadeX: 15 });
    ctx.strokeStyle = 'rgba(40,50,60,0.35)'; ctx.lineWidth = 1.5;
    for (let yy = -220; yy < -150; yy += 14) { ctx.beginPath(); ctx.moveTo(-44, yy); ctx.lineTo(44, yy); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-54, -228); ctx.lineTo(0, -262); ctx.lineTo(54, -228); ctx.closePath(); fs(ctx, C.roofDark, 2.4);
    ctx.restore();
  }

  stationBuilding(ctx, x, base, w) {
    const h = 150;
    ctx.save();
    ctx.translate(x, base);
    // Sockel
    ctx.beginPath(); rr(ctx, -10, -14, w + 20, 18, 3); fs(ctx, '#cbbd9f', 2.4);
    // Wände
    ctx.beginPath(); rr(ctx, 0, -h, w, h - 12, 2); cel(ctx, C.wall, { shadeX: w * 0.82, bounds: [0, -300, w, 400] });
    // Säulen und Bogenfenster mit grünen Fensterläden
    const n = Math.max(4, Math.floor(w / 95));
    const step = w / n;
    for (let i = 0; i < n; i++) {
      const cx = step * (i + 0.5);
      const center = i === Math.floor(n / 2);
      if (center) {
        // Haupteingang
        ctx.beginPath();
        ctx.moveTo(cx - 30, -12); ctx.lineTo(cx - 30, -90); ctx.arc(cx, -90, 30, Math.PI, 0); ctx.lineTo(cx + 30, -12); ctx.closePath();
        fs(ctx, '#5a3b2b', 2.4);
        ctx.beginPath(); ctx.moveTo(cx, -120); ctx.lineTo(cx, -12); ctx.strokeStyle = shade('#5a3b2b', 0.25); ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - 20, -40); ctx.lineTo(cx - 20, -98); ctx.arc(cx, -98, 20, Math.PI, 0); ctx.lineTo(cx + 20, -40); ctx.closePath();
        fs(ctx, '#3b3a44', 2.2);
        ctx.beginPath(); rr(ctx, cx - 31, -112, 11, 72, 2); rr(ctx, cx + 20, -112, 11, 72, 2); fs(ctx, C.trimGreen, 1.8);
        ctx.strokeStyle = shade(C.trimGreen, -0.25); ctx.lineWidth = 1;
        ctx.beginPath(); for (let yy = -106; yy < -44; yy += 6) { ctx.moveTo(cx - 30, yy); ctx.lineTo(cx - 21, yy); ctx.moveTo(cx + 21, yy); ctx.lineTo(cx + 30, yy); } ctx.stroke();
      }
      if (i > 0) { ctx.beginPath(); rr(ctx, step * i - 5, -h, 10, h - 12, 2); fs(ctx, shade(C.wall, 0.15), 1.8); }
    }
    // Fries
    ctx.beginPath(); rr(ctx, -6, -h - 8, w + 12, 12, 2); fs(ctx, C.cream, 2.2);
    // Dach (zwei Ebenen, Thai-Stil)
    this.thaiRoof(ctx, -30, -h - 6, w + 60, 70, C.roof);
    // Mittlerer Pavillon mit höherem Giebel
    const pw = Math.min(260, w * 0.38);
    const px = w / 2 - pw / 2;
    ctx.beginPath(); rr(ctx, px + 20, -h - 80, pw - 40, 70, 2); cel(ctx, C.wall, { shadeX: px + pw * 0.75, bounds: [px, -400, pw, 400] });
    // Uhr
    ctx.beginPath(); circle(ctx, w / 2, -h - 46, 20); fs(ctx, '#fffaf0', 2.4);
    ctx.beginPath(); ctx.moveTo(w / 2, -h - 46); ctx.lineTo(w / 2, -h - 60); ctx.moveTo(w / 2, -h - 46); ctx.lineTo(w / 2 + 9, -h - 42);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
    this.thaiGable(ctx, px, -h - 76, pw, 110);
    // Schriftzug am Gebäude
    ctx.fillStyle = C.maroon;
    ctx.font = `700 22px ${THAI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`สถานีรถไฟ${this.stationTh}`, w / 2, -h + 22);
    ctx.restore();
  }

  /** Mehrstufiges, geschwungenes Walmdach mit goldenen Ziermotiven. */
  thaiRoof(ctx, x, y, w, h, color) {
    for (let tier = 0; tier < 2; tier++) {
      const ty = y - tier * h * 0.48;
      const inset = tier * w * 0.12;
      ctx.beginPath();
      ctx.moveTo(x + inset - 10, ty + 4);
      ctx.quadraticCurveTo(x + inset + w * 0.08, ty - h * 0.15, x + inset + w * 0.16, ty - h * 0.62);
      ctx.lineTo(x + w - inset - w * 0.16, ty - h * 0.62);
      ctx.quadraticCurveTo(x + w - inset - w * 0.08, ty - h * 0.15, x + w - inset + 10, ty + 4);
      ctx.closePath();
      cel(ctx, tier ? shade(color, 0.06) : color, { shadeX: x + w * 0.75, bounds: [x, ty - 200, w, 300] });
      // Ziegelreihen
      ctx.save(); ctx.clip();
      ctx.strokeStyle = rgba(shade(color, -0.4), 0.5); ctx.lineWidth = 1.4;
      for (let yy = ty - h * 0.55; yy < ty + 4; yy += 9) { ctx.beginPath(); ctx.moveTo(x - 20, yy); ctx.lineTo(x + w + 20, yy); ctx.stroke(); }
      ctx.restore();
      // goldene Traufkante
      ctx.beginPath(); ctx.moveTo(x + inset - 10, ty + 4); ctx.lineTo(x + w - inset + 10, ty + 4);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
      // Hang-Hong (Schwanzspitzen) an den Ecken
      for (const sx of [x + inset - 10, x + w - inset + 10]) {
        const d = sx < x + w / 2 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(sx, ty + 4); ctx.quadraticCurveTo(sx + d * 14, ty, sx + d * 12, ty - 14);
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.stroke();
      }
    }
  }

  /** Spitzer Thai-Giebel mit Chofa (Hornspitze) und Bai-Raka-Zacken. */
  thaiGable(ctx, x, y, w, h) {
    const cx = x + w / 2;
    ctx.beginPath();
    ctx.moveTo(x - 14, y);
    ctx.quadraticCurveTo(cx - w * 0.2, y - h * 0.6, cx, y - h);
    ctx.quadraticCurveTo(cx + w * 0.2, y - h * 0.6, x + w + 14, y);
    ctx.closePath();
    cel(ctx, C.roof, { shadeX: cx, bounds: [x, y - h - 20, w, h + 40] });
    // Giebelfeld
    ctx.beginPath();
    ctx.moveTo(x + 22, y);
    ctx.quadraticCurveTo(cx - w * 0.14, y - h * 0.5, cx, y - h * 0.82);
    ctx.quadraticCurveTo(cx + w * 0.14, y - h * 0.5, x + w - 22, y);
    ctx.closePath();
    fs(ctx, C.trimGreen, 2.2);
    // Ornament im Giebel
    ctx.beginPath(); circle(ctx, cx, y - h * 0.35, 12); fs(ctx, C.gold, 1.8);
    ctx.beginPath(); circle(ctx, cx, y - h * 0.35, 5); fs(ctx, C.roof, 1.2);
    // goldene Bargeboards mit Zacken
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side < 0 ? x - 14 : x + w + 14, y);
      ctx.quadraticCurveTo(cx + side * w * 0.2, y - h * 0.6, cx, y - h);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = C.gold; ctx.lineWidth = 5.5; ctx.stroke();
      for (let t = 0.15; t < 0.9; t += 0.14) {
        const bx = (side < 0 ? x - 14 : x + w + 14) + (cx - (side < 0 ? x - 14 : x + w + 14)) * t;
        const by = y - h * (t * t * 0.4 + t * 0.6);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + side * 5, by - 9); ctx.lineTo(bx - side * 3, by - 4); ctx.closePath();
        fs(ctx, C.gold, 1.4);
      }
      // Hang Hong unten
      const ex = side < 0 ? x - 14 : x + w + 14;
      ctx.beginPath(); ctx.moveTo(ex, y); ctx.quadraticCurveTo(ex + side * 16, y + 2, ex + side * 14, y - 16);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
    }
    // Chofa an der Spitze
    ctx.beginPath();
    ctx.moveTo(cx - 3, y - h + 2);
    ctx.quadraticCurveTo(cx - 2, y - h - 22, cx + 14, y - h - 30);
    ctx.quadraticCurveTo(cx + 4, y - h - 18, cx + 4, y - h + 2);
    ctx.closePath();
    fs(ctx, C.gold, 2);
  }

  tukTuk(ctx, x, base) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(0.75, 0.75);
    ctx.beginPath(); rr(ctx, -60, -70, 110, 50, 10); cel(ctx, '#2f7fc4', { shadeX: 20 });
    ctx.beginPath(); ctx.moveTo(-64, -70); ctx.quadraticCurveTo(-10, -100, 56, -72); ctx.closePath(); fs(ctx, '#f2c230', 2.4);
    ctx.beginPath(); rr(ctx, -64, -104, 124, 10, 4); fs(ctx, '#f2c230', 2.4);
    ctx.beginPath(); rr(ctx, -50, -94, 4, 28, 1); rr(ctx, 46, -94, 4, 28, 1); fs(ctx, '#ccc', 1.4);
    ctx.beginPath(); rr(ctx, 50, -48, 26, 22, 6); fs(ctx, '#2f7fc4', 2.2);
    ctx.fillStyle = OUTLINE;
    for (const wx of [-40, 30, 66]) { ctx.beginPath(); circle(ctx, wx, -18, 14); ctx.fill(); ctx.beginPath(); circle(ctx, wx, -18, 6); ctx.fillStyle = '#aaa'; ctx.fill(); ctx.fillStyle = OUTLINE; }
    ctx.fillStyle = '#fff';
    ctx.font = `800 13px ${THAI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('ตุ๊กตุ๊ก', -6, -42);
    ctx.restore();
  }

  bougainvillea(ctx, x, base, s) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    const r = prng(Math.floor(x));
    ctx.beginPath();
    for (let i = 0; i < 9; i++) circle(ctx, -30 + r() * 60, -20 - r() * 40, 18 + r() * 8);
    fs(ctx, '#4f8f45', 2);
    ctx.fillStyle = '#e8559a';
    for (let i = 0; i < 22; i++) { ctx.beginPath(); circle(ctx, -40 + r() * 80, -8 - r() * 60, 3 + r() * 3); ctx.fill(); }
    ctx.restore();
  }

  semaphore(ctx, x, base) {
    ctx.save();
    ctx.translate(x, base);
    ctx.beginPath(); rr(ctx, -4, -250, 8, 250, 2); fs(ctx, '#ececec', 2);
    ctx.beginPath(); ctx.moveTo(4, -230); ctx.lineTo(54, -250); ctx.lineTo(56, -238); ctx.lineTo(4, -218); ctx.closePath(); fs(ctx, '#d9483b', 2);
    ctx.beginPath(); ctx.moveTo(30, -240); ctx.lineTo(32, -229); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); circle(ctx, 0, -256, 7); fs(ctx, '#3a3a40', 2);
    ctx.restore();
  }

  track(ctx) {
    const W = this.W;
    // Schotterbett
    ctx.beginPath(); ctx.rect(0, 690, W, 60);
    ctx.fillStyle = C.ballast; ctx.fill();
    const r = prng(99);
    ctx.fillStyle = C.ballastDark;
    for (let i = 0; i < W / 3; i++) { ctx.beginPath(); circle(ctx, r() * W, 692 + r() * 52, 1.5 + r() * 2); ctx.fill(); }
    ctx.fillStyle = shade(C.ballast, 0.2);
    for (let i = 0; i < W / 5; i++) { ctx.beginPath(); circle(ctx, r() * W, 692 + r() * 52, 1 + r() * 1.5); ctx.fill(); }
    // Schwellen
    for (let x = 0; x < W + 30; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 708); ctx.lineTo(x + 16, 708); ctx.lineTo(x + 12, 730); ctx.lineTo(x - 6, 730); ctx.closePath();
      fs(ctx, C.sleeper, 1.4);
    }
    // Schienen (hinten und vorne, Meterspur)
    for (const [y, h] of [[708, 5], [RAIL_Y - 3, 7]]) {
      ctx.beginPath(); ctx.rect(-5, y, W + 10, h);
      ctx.fillStyle = C.rail; ctx.fill();
      ctx.fillStyle = C.railDark; ctx.fillRect(-5, y + h - 2, W + 10, 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.strokeRect(-5, y, W + 10, h);
    }
  }

  // ---------------------------------------------------------------------------------------
  drawPlatform(ctx) {
    const W = this.W;
    // Bahnsteigoberfläche
    const g = ctx.createLinearGradient(0, EDGE_Y, 0, SCENE_H);
    g.addColorStop(0, C.concrete);
    g.addColorStop(1, shade(C.concrete, 0.12));
    ctx.fillStyle = g;
    ctx.fillRect(0, EDGE_Y, W, SCENE_H - EDGE_Y);
    // Kante
    ctx.fillStyle = C.concreteDark;
    ctx.fillRect(0, EDGE_Y, W, 8);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, EDGE_Y); ctx.lineTo(W, EDGE_Y); ctx.stroke();
    // gelbe Sicherheitslinie + Noppenstreifen
    ctx.fillStyle = C.yellow;
    ctx.fillRect(0, EDGE_Y + 18, W, 9);
    ctx.fillStyle = shade(C.yellow, -0.15);
    for (let x = 6; x < W; x += 14) { ctx.beginPath(); circle(ctx, x, EDGE_Y + 22.5, 2); ctx.fill(); }
    // Fliesenfugen (perspektivisch)
    ctx.strokeStyle = rgba('#8a7a5a', 0.28);
    ctx.lineWidth = 1.2;
    let yy = EDGE_Y + 40;
    let gap = 26;
    while (yy < SCENE_H) {
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      yy += gap; gap *= 1.15;
    }
    const vp = W / 2;
    for (let x = -W; x < W * 2; x += 110) {
      ctx.beginPath(); ctx.moveTo(vp + (x - vp) * 0.55, EDGE_Y + 40); ctx.lineTo(x, SCENE_H); ctx.stroke();
    }
    // Requisiten links: Bank mit Gepäck, Tonkrug, Topfpflanze
    if (this.full) {
      this.bench(ctx, 30, 960);
      this.waterJar(ctx, 150, 1050);
    } else {
      this.standingSign(ctx, 40, 975);
    }
    this.plant(ctx, this.full ? 120 : 260, 840, 0.9);
    this.foodCartDraw(ctx, this.foodCart.x, this.foodCart.y);
    this.plant(ctx, W - 40, 860, 0.8);
  }

  bench(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // Holzbank im Bahnhofsstil
    ctx.beginPath(); rr(ctx, 0, -40, 140, 10, 3); fs(ctx, C.wood, 2.2);
    ctx.beginPath(); rr(ctx, 0, -75, 140, 9, 3); rr(ctx, 0, -60, 140, 9, 3); fs(ctx, C.wood, 2);
    ctx.beginPath(); rr(ctx, 8, -80, 8, 80, 2); rr(ctx, 124, -80, 8, 80, 2); fs(ctx, '#3f4148', 2);
    // Gepäck: Korb mit Mangos + Reisetasche
    ctx.beginPath(); ctx.moveTo(30, -42); ctx.lineTo(70, -42); ctx.lineTo(66, -66); ctx.lineTo(34, -66); ctx.closePath(); fs(ctx, '#c79a5a', 2);
    ctx.fillStyle = '#f2b33d';
    for (const [mx, my] of [[42, -70], [52, -73], [61, -69]]) { ctx.beginPath(); ellipse(ctx, mx, my, 6, 4.6); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.beginPath(); rr(ctx, 84, -66, 44, 24, 8); cel(ctx, '#3f6fc4', { shadeX: 110 });
    ctx.beginPath(); ctx.moveTo(94, -66); ctx.quadraticCurveTo(106, -82, 118, -66); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
  }

  waterJar(ctx, x, y) {
    // Großer Tonkrug (โอ่ง) mit Drachenmuster
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(-20, -60); ctx.quadraticCurveTo(-46, -36, -26, 0); ctx.lineTo(26, 0); ctx.quadraticCurveTo(46, -36, 20, -60); ctx.closePath();
    cel(ctx, '#7a4a2a', { shadeX: 10 });
    ctx.beginPath(); rr(ctx, -24, -66, 48, 8, 3); fs(ctx, '#6a3e22', 2);
    ctx.strokeStyle = '#e6b53d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-28, -32); ctx.bezierCurveTo(-12, -46, 0, -20, 12, -34); ctx.bezierCurveTo(20, -42, 26, -30, 30, -30); ctx.stroke();
    ctx.restore();
  }

  plant(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Frangipani im Topf
    ctx.beginPath(); ctx.moveTo(-26, -40); ctx.lineTo(26, -40); ctx.lineTo(20, 0); ctx.lineTo(-20, 0); ctx.closePath(); cel(ctx, '#c4683c', { shadeX: 6 });
    ctx.beginPath(); rr(ctx, -30, -46, 60, 9, 3); fs(ctx, '#b25a32', 2);
    ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(-10, -100); ctx.moveTo(0, -44); ctx.lineTo(14, -110);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#8f7a5e'; ctx.lineWidth = 4; ctx.stroke();
    for (const [lx, ly, a] of [[-10, -102, -0.6], [14, -112, 0.4], [-22, -88, -1.2], [26, -96, 1.0], [2, -122, 0]]) {
      ctx.beginPath(); ctx.ellipse(lx, ly, 22, 8, a, 0, Math.PI * 2); cel(ctx, '#5a9a48', { shadeX: lx + 4, lw: 1.8 });
    }
    for (const [fx, fy] of [[-6, -112], [18, -122], [-20, -96]]) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 4.4, 2.6, a, 0, Math.PI * 2); fs(ctx, '#fff8ec', 1);
      }
      ctx.beginPath(); circle(ctx, fx, fy, 2.2); ctx.fillStyle = '#f6c945'; ctx.fill();
    }
    ctx.restore();
  }

  foodCartDraw(ctx, x, y) {
    // Garküchen-Wagen mit Sonnenschirm – Gai Yang (gegrilltes Hähnchen)
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(0, -60); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-90, -140); ctx.quadraticCurveTo(0, -200, 90, -140); ctx.closePath();
    ctx.fillStyle = '#e8483b'; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#fafaf6';
    for (let i = -4; i < 4; i += 2) { ctx.beginPath(); ctx.moveTo(0, -185); ctx.lineTo(i * 25, -138); ctx.lineTo((i + 1) * 25, -138); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(-90, -140); ctx.quadraticCurveTo(0, -200, 90, -140); ctx.closePath(); fs(ctx, null, 2.4);
    ctx.beginPath(); rr(ctx, -70, -70, 140, 52, 4); cel(ctx, '#d9e4ea', { shadeX: 30 });
    ctx.beginPath(); rr(ctx, -74, -78, 148, 10, 3); fs(ctx, '#9aa7ae', 2);
    // Glasvitrine mit Spießen
    ctx.beginPath(); rr(ctx, -58, -112, 116, 36, 4); fs(ctx, 'rgba(200,235,250,0.55)', 2);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(-46 + i * 23, -84); ctx.lineTo(-40 + i * 23, -108); ctx.strokeStyle = '#d9b56a'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); rr(ctx, -48 + i * 23, -104, 10, 14, 3); fs(ctx, '#a8582a', 1.2);
    }
    ctx.fillStyle = '#c4392e';
    ctx.font = `800 15px ${THAI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('ไก่ย่าง', 0, -40);
    ctx.fillStyle = OUTLINE;
    for (const wx of [-50, 50]) { ctx.beginPath(); circle(ctx, wx, -12, 12); ctx.fill(); ctx.beginPath(); circle(ctx, wx, -12, 4); ctx.fillStyle = '#aaa'; ctx.fill(); ctx.fillStyle = OUTLINE; }
    ctx.restore();
  }

  stationSignBoard(ctx, x, y, w, h) {
    // Stationsschild im Stil der thailändischen Staatsbahn: weiß, Thai groß, Englisch darunter,
    // Nachbarbahnhöfe links/rechts.
    ctx.beginPath(); rr(ctx, x, y, w, h, 6); fs(ctx, '#fdfcf7', 3);
    ctx.beginPath(); rr(ctx, x + 6, y + 6, w - 12, h - 12, 4); ctx.strokeStyle = '#2d3e8e'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#1d2233';
    ctx.textAlign = 'center';
    ctx.font = `700 ${h * 0.34}px ${THAI_FONT}`;
    ctx.fillText(this.stationTh, x + w / 2, y + h * 0.43);
    ctx.font = `800 ${h * 0.17}px ${UI_FONT}`;
    ctx.fillText(this.stationEn, x + w / 2, y + h * 0.64);
    ctx.fillStyle = '#d9483b';
    ctx.fillRect(x + 10, y + h * 0.72, w - 20, 2.5);
    ctx.fillStyle = '#1d2233';
    ctx.font = `600 ${h * 0.12}px ${THAI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('◀ กรุงเทพฯ  Bangkok', x + 14, y + h * 0.88);
    ctx.textAlign = 'right';
    ctx.fillText('Chiang Mai  เชียงใหม่ ▶', x + w - 14, y + h * 0.88);
  }

  standingSign(ctx, x, y) {
    ctx.beginPath(); rr(ctx, x + 20, y - 150, 8, 150, 2); rr(ctx, x + 222, y - 150, 8, 150, 2); fs(ctx, '#3f4148', 2);
    this.stationSignBoard(ctx, x, y - 200, 250, 100);
  }

  // ---------------------------------------------------------------------------------------
  drawCanopy(ctx) {
    const W = this.W;
    // Dachunterseite (Holzlattung)
    ctx.fillStyle = C.wood;
    ctx.fillRect(0, 0, W, 72);
    ctx.fillStyle = C.woodDark;
    for (let y = 8; y < 72; y += 16) ctx.fillRect(0, y, W, 3);
    for (let x = 30; x < W; x += 210) { ctx.fillStyle = C.woodDark; ctx.fillRect(x, 0, 14, 72); }
    // Geschnitzte Holzblende (cremefarben, mit Ausschnitten und Bogenkante)
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.lineTo(W, 62);
    ctx.lineTo(W, 96);
    for (let x = W; x > 0; x -= 32) {
      ctx.quadraticCurveTo(x - 16, 124, x - 32, 96);
    }
    ctx.closePath();
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.fillStyle = C.maroon;
    ctx.fillRect(0, 62, W, 7);
    ctx.fillStyle = shade(C.cream, -0.25);
    for (let x = 16; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 76); ctx.lineTo(x + 6, 84); ctx.lineTo(x, 92); ctx.lineTo(x - 6, 84); ctx.closePath();
      ctx.fill();
      ctx.beginPath(); circle(ctx, x + 16, 82, 2.5); ctx.fill();
    }
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 69); ctx.lineTo(W, 69); ctx.stroke();
    // Hängendes Stationsschild + Uhr
    const sw = 330;
    const sx = Math.min(W - sw - 40, Math.max(40, W * 0.36 - sw / 2));
    ctx.beginPath(); ctx.moveTo(sx + 40, 100); ctx.lineTo(sx + 40, 128); ctx.moveTo(sx + sw - 40, 100); ctx.lineTo(sx + sw - 40, 128);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
    this.stationSignBoard(ctx, sx, 126, sw, 104);
    const cx = sx + sw + 70;
    ctx.beginPath(); ctx.moveTo(cx, 100); ctx.lineTo(cx, 130); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); circle(ctx, cx, 160, 30); fs(ctx, '#3f4148', 3);
    ctx.beginPath(); circle(ctx, cx, 160, 24); fs(ctx, '#fffaf0', 1.5);
    ctx.strokeStyle = OUTLINE;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 19, 160 + Math.sin(a) * 19); ctx.lineTo(cx + Math.cos(a) * 22, 160 + Math.sin(a) * 22); ctx.lineWidth = 1.5; ctx.stroke(); }
    this.clockX = cx;
    this.boardX = Math.min(W - 420, cx + 120);
  }

  /** Live gezeichnete Teile des Dachs: Ventilatoren und Anzeigetafel. */
  drawCanopyLive(ctx, t, info) {
    if (!this.full) return;
    const W = this.W;
    // Uhrzeiger (Systemzeit)
    if (this.clockX) {
      const d = new Date();
      const hA = ((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2 - Math.PI / 2;
      const mA = (d.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round';
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(this.clockX, 160); ctx.lineTo(this.clockX + Math.cos(hA) * 12, 160 + Math.sin(hA) * 12); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(this.clockX, 160); ctx.lineTo(this.clockX + Math.cos(mA) * 18, 160 + Math.sin(mA) * 18); ctx.stroke();
    }
    // Ventilatoren
    for (const fx of this.fanXs) {
      if (Math.abs(fx - (this.clockX || -999)) < 90) continue;
      ctx.beginPath(); ctx.moveTo(fx, 96); ctx.lineTo(fx, 126); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      const a = t * 9 + fx;
      for (let i = 0; i < 3; i++) {
        const ang = a + (i * Math.PI * 2) / 3;
        const ex = Math.cos(ang) * 58;
        const ey = Math.sin(ang) * 9;
        ctx.beginPath();
        ctx.ellipse(fx + ex / 2, 130 + ey / 2, Math.abs(ex / 2) + 6, 5, 0, 0, Math.PI * 2);
        ctx.fillStyle = Math.sin(ang) > 0 ? '#6e4a33' : '#8a5f43';
        ctx.fill();
        ctx.lineWidth = 1.6; ctx.strokeStyle = OUTLINE; ctx.stroke();
      }
      ctx.beginPath(); ellipse(ctx, fx, 128, 13, 8); fs(ctx, '#e8e2d2', 2);
    }
    // LED-Anzeigetafel (gelbe Schrift auf Schwarz)
    if (info && this.boardX && this.boardX > 0) {
      const bx = this.boardX;
      const bw = Math.min(400, W - bx - 30);
      if (bw < 240) return;
      ctx.beginPath(); ctx.moveTo(bx + 30, 100); ctx.lineTo(bx + 30, 128); ctx.moveTo(bx + bw - 30, 100); ctx.lineTo(bx + bw - 30, 128);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); rr(ctx, bx, 126, bw, 92, 6); fs(ctx, '#1b1a20', 3);
      ctx.save();
      ctx.beginPath(); rr(ctx, bx + 8, 132, bw - 16, 80, 3); ctx.clip();
      ctx.fillStyle = '#ffb627';
      ctx.shadowColor = 'rgba(255,170,40,0.8)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'left';
      ctx.font = `700 19px ${THAI_FONT}`;
      ctx.fillText(info.line1, bx + 16, 157);
      ctx.font = `700 17px ${UI_FONT}`;
      // Lauftext für lange Namen
      const tw = ctx.measureText(info.line2).width;
      const avail = bw - 32;
      const off = tw > avail ? ((t * 60) % (tw + 80)) : 0;
      ctx.fillText(info.line2, bx + 16 - off, 182);
      if (off) ctx.fillText(info.line2, bx + 16 - off + tw + 80, 182);
      ctx.font = `700 15px ${UI_FONT}`;
      ctx.fillStyle = info.blink && Math.floor(t * 2) % 2 ? '#7a5a20' : '#ffb627';
      ctx.fillText(info.line3, bx + 16, 204);
      ctx.restore();
    }
  }

  /** Säulen des Bahnsteigdachs (vor dem Zug, hinter den Figuren). */
  drawPosts(ctx) {
    if (!this.full) return;
    for (const x of this.fanXs.filter((_, i) => i % 2 === 1)) {
      const px = x + 210;
      if (px > this.W - 60) continue;
      ctx.beginPath(); rr(ctx, px - 8, 96, 16, EDGE_Y + 38 - 96, 3); cel(ctx, C.post, { shadeX: px + 2 });
      ctx.beginPath(); rr(ctx, px - 13, EDGE_Y + 28, 26, 12, 3); fs(ctx, shade(C.post, -0.2), 2);
      // Zierkonsolen
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(px, 150); ctx.quadraticCurveTo(px + d * 6, 112, px + d * 46, 104);
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = C.post; ctx.lineWidth = 4; ctx.stroke();
      }
    }
  }
}
