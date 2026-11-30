// Band-Stil: kompakter Zug, der unten durch den Stream fährt. Thai-Diesellok + ein offener
// Waggon pro Zuschauer, kleiner Thai-Bahnhof. Alle Maße in logischen Pixeln (Referenz 1920×1080).
import { OUTLINE, shade, rr, fs, cel, circle, THAI_FONT, UI_FONT, outlinedText } from './gfx.js';
import { Scene } from './scene.js';
import { drawFigure } from './avatar-render.js';

export const RAIL = 1060; // Radaufstandslinie
export const LOCO = { len: 300, top: RAIL - 150, belt: RAIL - 80, bot: RAIL - 34, win: { x: 36, y: RAIL - 136, w: 64, h: 52 }, stack: 196 };
export const WAGON = { len: 168, gap: 12, rim: RAIL - 70, bot: RAIL - 24 };
export const PASSENGER_SCALE = 1.2;
export const LEADER_SCALE = 1.42;

const CREAM = '#f3e6c4';
const RED = '#c8352e';
const STRIPE = '#f2b33d';
const STEEL = '#45474f';
const WIN = '#3a3341';

// Szenen-Hilfen wiederverwenden (Thai-Dach, Palmen, Schild)
const S = Object.create(Scene.prototype);
export function setStationNames(th, en) {
  S.stationTh = th;
  S.stationEn = en;
}
setStationNames('ชุมทางเรด', 'RAID JUNCTION');

function wheel(ctx, x, y, r, rot) {
  ctx.beginPath(); circle(ctx, x, y, r); fs(ctx, '#2f3037', 2.2);
  ctx.beginPath(); circle(ctx, x, y, r * 0.7); fs(ctx, '#6b6e78', 1.4);
  ctx.strokeStyle = '#2b2c33'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const a = rot + (i * Math.PI) / 2;
    ctx.moveTo(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
    ctx.lineTo(x - Math.cos(a) * r * 0.66, y - Math.sin(a) * r * 0.66);
  }
  ctx.stroke();
  ctx.beginPath(); circle(ctx, x, y, r * 0.22); fs(ctx, '#d0d3d8', 1.2);
}

/** Gleis über die ganze Breite (dezent, damit es zum Stream passt). */
export function drawTrack(ctx, W, offset = 0) {
  ctx.fillStyle = '#9a8f7c';
  ctx.beginPath(); rr(ctx, -10, RAIL + 4, W + 20, 14, 4); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  const o = ((offset % 24) + 24) % 24;
  for (let x = 4 + o - 24; x < W; x += 24) { ctx.beginPath(); rr(ctx, x, RAIL + 3, 14, 8, 2); fs(ctx, '#6e5440', 1.4); }
  ctx.beginPath(); rr(ctx, -10, RAIL - 1, W + 20, 6, 2); fs(ctx, '#b9bec6', 1.8);
}

/** Bahnhof über die volle Breite: Empfangsgebäude, langer Bahnsteig, Bänke, Pflanzen, Garküche. */
export function drawStationWide(ctx, W) {
  const P = PLATFORM_Y;
  // Bäume dahinter
  const trees = [[0.04, 'palm', 0.55, 1], [0.2, 'banana', 0.5], [0.42, 'palm', 0.5, -1], [0.7, 'palm', 0.52, 1], [0.83, 'banana', 0.46], [0.97, 'palm', 0.5, -1]];
  for (const [fx, kind, sc, dir] of trees) {
    if (kind === 'palm') S.palm(ctx, W * fx, P, sc, dir); else S.bananaTree(ctx, W * fx, P, sc);
  }
  // Empfangsgebäude
  ctx.save();
  ctx.translate(W * 0.56, P);
  ctx.scale(0.62, 0.62);
  S.stationBuilding(ctx, -320, 0, 640);
  ctx.restore();
  // Bahnsteig
  ctx.beginPath(); rr(ctx, -12, P, W + 24, RAIL - 4 - P, 3); ctx.fillStyle = '#dccfb5'; ctx.fill();
  ctx.fillStyle = '#c6b796'; ctx.fillRect(-10, P + 12, W + 20, RAIL - 18 - P);
  ctx.strokeStyle = 'rgba(90,70,50,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); for (let bx = 20; bx < W; bx += 46) { ctx.moveTo(bx, P + 12); ctx.lineTo(bx, RAIL - 6); } ctx.stroke();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-10, P + 4, W + 20, 5);
  ctx.beginPath(); rr(ctx, -12, P, W + 24, RAIL - 4 - P, 3); fs(ctx, null, 2.2);
  // Requisiten (verkleinert)
  const prop = (fn, x, s) => { ctx.save(); ctx.translate(x, P + 2); ctx.scale(s, s); fn(); ctx.restore(); };
  prop(() => S.bench(ctx, 0, 0), W * 0.09, 0.55);
  prop(() => S.waterJar(ctx, 0, 0), W * 0.17, 0.55);
  prop(() => S.plant(ctx, 0, 0, 1), W * 0.38, 0.55);
  prop(() => S.plant(ctx, 0, 0, 1), W * 0.74, 0.55);
  prop(() => S.bench(ctx, 0, 0), W * 0.62 + 120, 0.55);
  prop(() => S.foodCartDraw(ctx, 0, 0), W * 0.92, 0.6);
  // Stationsschild auf zwei Pfosten
  const sx = W * 0.78;
  ctx.beginPath(); rr(ctx, sx + 16, P - 92, 6, 92, 2); rr(ctx, sx + 136, P - 92, 6, 92, 2); fs(ctx, '#3f4148', 1.8);
  S.stationSignBoard(ctx, sx, P - 154, 158, 66);
}

/** Position der Bahnhofsuhr (Countdown). */
export function clockPos(W) {
  return { x: W * 0.28, y: PLATFORM_Y - 212, r: 56 };
}

/** Bahnhofsuhr als Countdown bis zur Zugankunft. frac = verbleibender Anteil (1 → 0). */
export function drawClock(ctx, W, frac, secs, t) {
  const { x, y, r } = clockPos(W);
  // Mast
  ctx.beginPath(); rr(ctx, x - 5, y + r - 4, 10, PLATFORM_Y - (y + r) + 6, 2); fs(ctx, '#2f6b55', 2);
  ctx.beginPath(); rr(ctx, x - 12, PLATFORM_Y - 6, 24, 8, 2); fs(ctx, '#245344', 1.8);
  // Gehäuse
  ctx.beginPath(); circle(ctx, x, y, r + 8); fs(ctx, '#2f6b55', 3);
  ctx.beginPath(); circle(ctx, x, y, r); fs(ctx, '#fffaf0', 2);
  // verbleibende Zeit als Tortenstück
  if (frac > 0) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r - 5, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = secs <= 5 ? 'rgba(217,72,59,0.35)' : 'rgba(242,193,48,0.45)';
    ctx.fill();
  }
  ctx.strokeStyle = OUTLINE;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4)); ctx.lineTo(x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10));
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.6; ctx.stroke();
  }
  // Zeiger auf die Restzeit
  const a = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
  ctx.strokeStyle = '#d9483b'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); circle(ctx, x, y, 4); fs(ctx, '#d9483b', 1.4);
  // Sekunden digital
  const pulse = secs <= 5 && secs > 0 ? 1 + Math.max(0, Math.sin(t * Math.PI * 2)) * 0.12 : 1;
  ctx.save();
  ctx.translate(x, y + 2);
  ctx.scale(pulse, pulse);
  const txt = secs > 0 ? String(secs) : '0';
  outlinedText(ctx, txt, 0, 12, { size: secs > 0 ? 38 : 30, color: secs <= 5 ? '#d9483b' : '#2b2230', stroke: '#fffaf0', lw: 5, weight: 900 });
  ctx.restore();
  // Beschriftung
  outlinedText(ctx, secs > 0 ? 'Zug kommt in' : 'Zug fährt ein!', x, y - r - 18, { size: 18, color: '#ffffff', lw: 5, weight: 800 });
  outlinedText(ctx, 'รถไฟกำลังมา', x, y - r - 38, { size: 15, color: '#ffd34d', lw: 4, weight: 700, font: THAI_FONT });
}

/** Landschaft hinter dem Bahnhof (sichtbar, wenn die Kamera mit dem Zug mitfährt). */
export function drawTrackside(ctx, x, kind, label = '') {
  if (kind === 'palm') S.palm(ctx, x, RAIL - 6, 0.8, 1);
  else if (kind === 'banana') S.bananaTree(ctx, x, RAIL - 6, 0.75);
  else if (kind === 'signal') { ctx.save(); ctx.translate(x, RAIL - 4); ctx.scale(0.55, 0.55); S.semaphore(ctx, 0, 0); ctx.restore(); }
  else if (kind === 'km') {
    ctx.beginPath(); rr(ctx, x - 14, RAIL - 40, 28, 34, 3); fs(ctx, '#fdfcf7', 2);
    ctx.fillStyle = '#1d2233'; ctx.font = `800 12px ${UI_FONT}`; ctx.textAlign = 'center';
    ctx.fillText('กม.', x, RAIL - 26); ctx.fillText(String(label), x, RAIL - 12);
  }
}

export const PLATFORM_Y = RAIL - 98; // Oberkante Bahnsteig (höher als die Waggonwand -> Wartende bleiben sichtbar)

/** Kleiner thailändischer Bahnhof mit erhöhtem Bahnsteig. cx = Mitte des Gebäudes. */
export function drawStation(ctx, cx, W = 1920) {
  S.palm(ctx, cx - 190, PLATFORM_Y, 0.5, 1);
  S.bananaTree(ctx, cx + 200, PLATFORM_Y, 0.48);
  ctx.save();
  ctx.translate(cx, PLATFORM_Y);
  ctx.scale(0.5, 0.5);
  S.stationBuilding(ctx, -300, 0, 600);
  ctx.restore();
  const x0 = platformLeft(cx);
  const x1 = Math.max(cx + 320, W + 10);
  ctx.beginPath(); rr(ctx, x0, PLATFORM_Y, x1 - x0, RAIL - 4 - PLATFORM_Y, 3); cel(ctx, '#dccfb5', { shadeX: 99999 });
  ctx.fillStyle = '#c6b796'; ctx.fillRect(x0 + 2, PLATFORM_Y + 12, x1 - x0 - 4, RAIL - 18 - PLATFORM_Y);
  ctx.strokeStyle = 'rgba(90,70,50,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); for (let bx = x0 + 30; bx < x1; bx += 46) { ctx.moveTo(bx, PLATFORM_Y + 12); ctx.lineTo(bx, RAIL - 6); } ctx.stroke();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(x0 + 2, PLATFORM_Y + 4, x1 - x0 - 4, 5);
  ctx.beginPath(); rr(ctx, x0, PLATFORM_Y, x1 - x0, RAIL - 4 - PLATFORM_Y, 3); fs(ctx, null, 2.2);
  // Stationsschild auf zwei Pfosten
  const sx = cx + 120;
  ctx.beginPath(); rr(ctx, sx + 16, PLATFORM_Y - 92, 6, 92, 2); rr(ctx, sx + 136, PLATFORM_Y - 92, 6, 92, 2); fs(ctx, '#3f4148', 1.8);
  S.stationSignBoard(ctx, sx, PLATFORM_Y - 154, 158, 66);
}

export function platformLeft(cx) {
  return cx - 300;
}

/** Warteplätze auf dem Bahnsteig, vorne (links) beginnend. */
export function platformSpots(cx, n, spacing = 70) {
  const x0 = platformLeft(cx) + 40;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * spacing, y: PLATFORM_Y + 4 }));
}

/** Diesellok (Front links). leader: { av, name } */
export function drawLoco(ctx, x, { t = 0, rot = 0, leaderAv, leaderName, subtitle, headlight = 1 } = {}) {
  const L = LOCO;
  const len = L.len;
  ctx.save();
  ctx.translate(x, 0);
  // Fahrwerk
  ctx.beginPath(); rr(ctx, 6, L.bot - 2, len - 12, 12, 3); fs(ctx, STEEL, 2.2);
  ctx.beginPath(); rr(ctx, 110, L.bot + 8, 80, 16, 6); fs(ctx, '#5b5e68', 2);
  for (const bx of [-6, len - 2]) { ctx.beginPath(); rr(ctx, bx, L.bot, 10, 10, 2); fs(ctx, '#2f3038', 1.8); }
  ctx.beginPath(); ctx.moveTo(2, L.bot + 10); ctx.lineTo(30, L.bot + 10); ctx.lineTo(16, RAIL - 3); ctx.lineTo(-8, RAIL - 3); ctx.closePath(); fs(ctx, STRIPE, 2);
  for (const cxw of [62, 238]) {
    ctx.beginPath(); rr(ctx, cxw - 44, RAIL - 30, 88, 12, 4); fs(ctx, '#3b3d45', 2);
    for (const dx of [-24, 24]) wheel(ctx, cxw + dx, RAIL - 15, 15, -rot);
  }
  // Wagenkasten
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(14, L.bot); ctx.lineTo(3, L.bot - 22); ctx.lineTo(3, L.top + 34);
    ctx.quadraticCurveTo(5, L.top + 4, 26, L.top); ctx.lineTo(len - 10, L.top);
    ctx.quadraticCurveTo(len - 3, L.top, len - 3, L.top + 8); ctx.lineTo(len - 3, L.bot); ctx.closePath();
  };
  body(); ctx.fillStyle = CREAM; ctx.fill();
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = RED; ctx.fillRect(0, L.belt, len, L.bot - L.belt);
  ctx.fillStyle = STRIPE; ctx.fillRect(0, L.belt - 5, len, 5);
  ctx.fillStyle = RED; ctx.fillRect(0, L.top + 3, len, 5);
  ctx.fillStyle = 'rgba(40,10,20,0.18)'; ctx.fillRect(0, L.bot - 10, len, 10);
  ctx.restore();
  body(); fs(ctx, null, 2.6);
  // Dach, Auspuff, Hupe
  ctx.beginPath(); rr(ctx, 30, L.top - 8, len - 44, 11, 4); fs(ctx, '#8d9098', 2.2);
  ctx.beginPath(); rr(ctx, L.stack - 9, L.top - 20, 18, 14, 3); fs(ctx, '#3a3b42', 2);
  ctx.beginPath(); rr(ctx, 120, L.top - 13, 40, 7, 3); rr(ctx, 230, L.top - 13, 40, 7, 3); fs(ctx, '#6b6e77', 1.6);
  // Frontscheibe + Tür + Lüftungsgitter
  ctx.beginPath(); ctx.moveTo(8, L.top + 18); ctx.quadraticCurveTo(12, L.top + 9, 24, L.top + 8); ctx.lineTo(30, L.top + 8); ctx.lineTo(30, L.top + 52); ctx.lineTo(7, L.top + 52); ctx.closePath(); fs(ctx, WIN, 2.2);
  const w = L.win;
  ctx.beginPath(); rr(ctx, w.x, w.y, w.w, w.h, 5); fs(ctx, WIN, 2.4);
  ctx.beginPath(); rr(ctx, 108, L.top + 12, 26, L.bot - L.top - 16, 3); fs(ctx, null, 1.8);
  ctx.beginPath(); rr(ctx, 112, L.top + 18, 18, 20, 2); fs(ctx, WIN, 1.6);
  for (let gx = 150; gx < len - 20; gx += 72) {
    ctx.beginPath(); rr(ctx, gx, L.top + 14, 56, 28, 3); fs(ctx, shade(CREAM, -0.08), 1.8);
    ctx.strokeStyle = 'rgba(60,40,40,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); for (let sx = gx + 6; sx < gx + 54; sx += 6) { ctx.moveTo(sx, L.top + 18); ctx.lineTo(sx, L.top + 38); } ctx.stroke();
  }
  // Beschriftung + Emblem
  ctx.fillStyle = CREAM;
  ctx.textAlign = 'center';
  ctx.font = `800 20px ${UI_FONT}`;
  ctx.fillText('4019', 262, L.belt + 30);
  ctx.font = `700 15px ${THAI_FONT}`;
  ctx.fillText('รถไฟเรด', 196, L.belt + 29);
  ctx.beginPath(); circle(ctx, 140, L.belt + 23, 11); fs(ctx, STRIPE, 1.8);
  ctx.beginPath(); circle(ctx, 140, L.belt + 23, 4); fs(ctx, RED, 1.2);
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(140 + d * 9, L.belt + 20); ctx.quadraticCurveTo(140 + d * 22, L.belt + 12, 140 + d * 28, L.belt + 17); ctx.quadraticCurveTo(140 + d * 20, L.belt + 24, 140 + d * 9, L.belt + 26); fs(ctx, STRIPE, 1.4); }
  // Lampen
  ctx.beginPath(); rr(ctx, -2, L.top + 4, 8, 10, 2); rr(ctx, -2, L.bot - 20, 7, 9, 2); fs(ctx, '#fff6c8', 1.8);
  ctx.restore();

  if (headlight > 0) {
    const hx = x - 2;
    const hy = L.top + 9;
    const g = ctx.createRadialGradient(hx, hy, 2, hx, hy, 46);
    g.addColorStop(0, `rgba(255,248,200,${0.9 * headlight})`);
    g.addColorStop(1, 'rgba(255,236,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); circle(ctx, hx, hy, 46); ctx.fill();
  }

  // Raidleader lehnt sich aus dem Seitenfenster
  if (leaderAv) {
    const av = leaderAv;
    const sc = LEADER_SCALE;
    const fx = x + w.x + w.w / 2 - 14;
    const chin = (av.m.headCY + av.m.headR * av.m.headF - av.m.shoulderY) * sc; // Kinn liegt bei Chibis unter der Schulter
    const feetY = w.y + w.h - 6 - chin - av.m.shoulderY * sc + Math.sin(t * 2.2) * 1.5;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 300, 0, len + 600, w.y + w.h - 1); ctx.clip();
    drawFigure(ctx, av, { x: fx, y: feetY, scale: sc, facing: 1, noLegs: true, wave: 1, waveT: t });
    ctx.restore();
    ctx.beginPath(); rr(ctx, x + w.x - 5, w.y + w.h - 5, w.w + 10, 8, 3); fs(ctx, CREAM, 2);
  }
  if (leaderName) {
    const hx = x + w.x + w.w / 2 - 14;
    const headTop = w.y + w.h - 6 + (leaderAv ? (leaderAv.m.top - leaderAv.m.headCY - leaderAv.m.headR * leaderAv.m.headF) * LEADER_SCALE : -60);
    ctx.font = `900 34px ${UI_FONT}`;
    const nw = ctx.measureText(leaderName).width;
    const lx = Math.max(x - 20, hx - nw / 2);
    outlinedText(ctx, leaderName, lx, headTop - 14, { size: 34, color: '#ffd34d', lw: 7, weight: 900, align: 'left' });
    if (subtitle) outlinedText(ctx, subtitle, lx + nw + 12, headTop - 15, { size: 20, color: '#ffffff', lw: 5, weight: 800, align: 'left' });
  }
}

/** Offener Waggon. occupant: { av, name, color } oder null. */
export function drawWagon(ctx, x, { rot = 0, occupant = null, t = 0, idx = 0, showName = true, jumper = null } = {}) {
  const Wg = WAGON;
  const len = Wg.len;
  // Kupplung zum Vorgänger
  ctx.beginPath(); rr(ctx, x - Wg.gap - 2, Wg.bot - 6, Wg.gap + 4, 5, 2); fs(ctx, '#2f3038', 1.6);
  // Fahrwerk
  ctx.beginPath(); rr(ctx, x + 6, Wg.bot - 2, len - 12, 9, 2); fs(ctx, STEEL, 2);
  for (const wx of [32, len - 32]) wheel(ctx, x + wx, RAIL - 12, 12, -rot);
  // Rückwand innen (zeigt, dass der Waggon offen ist)
  ctx.beginPath(); rr(ctx, x + 6, Wg.rim - 8, len - 12, 14, 3); fs(ctx, shade(RED, -0.35), 2);
  // Fahrgast
  if (occupant?.av) {
    const sc = PASSENGER_SCALE;
    const bob = Math.sin(t * 7 + idx * 1.7) * 1.2;
    const feetY = Wg.rim - 8 - occupant.av.m.shoulderY * sc + bob + (occupant.sink || 0);
    drawFigure(ctx, occupant.av, { x: x + len / 2, y: feetY, scale: sc, facing: 1, noLegs: true, wave: occupant.wave || 0, waveT: t + idx });
  }
  if (jumper) jumper(ctx);
  // Seitenwand (vor dem Fahrgast)
  ctx.beginPath(); rr(ctx, x + 2, Wg.rim, len - 4, Wg.bot - Wg.rim, 5);
  cel(ctx, RED, { shadeX: x + len * 0.78, bounds: [x, Wg.rim, len, 60] });
  ctx.fillStyle = CREAM; ctx.fillRect(x + 4, Wg.rim + 3, len - 8, 6);
  ctx.strokeStyle = 'rgba(60,15,15,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); for (let rx = x + 24; rx < x + len - 10; rx += 24) { ctx.moveTo(rx, Wg.rim + 11); ctx.lineTo(rx, Wg.bot - 3); } ctx.stroke();
  ctx.beginPath(); rr(ctx, x + 2, Wg.rim, len - 4, Wg.bot - Wg.rim, 5); fs(ctx, null, 2.4);
  ctx.beginPath(); rr(ctx, x + len / 2 - 26, Wg.rim + 16, 52, 16, 3); fs(ctx, CREAM, 1.6);
  ctx.fillStyle = '#5a1f1f'; ctx.font = `700 11px ${THAI_FONT}`; ctx.textAlign = 'center';
  ctx.fillText(`ขบส. ${String(101 + idx)}`, x + len / 2, Wg.rim + 28);
  // Name über dem Kopf (wie in den Beispielen: Chatfarbe, dicke Kontur)
  if (occupant?.av && showName && occupant.name) {
    const topY = Wg.rim - 8 + (occupant.av.m.top - occupant.av.m.shoulderY) * PASSENGER_SCALE - 12;
    nameTag(ctx, occupant.name, x + len / 2, topY, occupant.color);
  }
}

export function nameTag(ctx, name, x, y, color) {
  const text = name.length > 18 ? `${name.slice(0, 17)}…` : name;
  outlinedText(ctx, text, x, y, { size: 22, color: color || '#ffd34d', lw: 6, weight: 900 });
}
