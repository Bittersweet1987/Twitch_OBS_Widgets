// Länder-Kulissen (Deutschland, Österreich, Schweiz, Thailand) für Bahnhof (Schiene) und
// Haltestelle (Straße). Alle Maße in logischen Pixeln (Referenz 1920×1080, Band unten).
import { OUTLINE, shade, rgba, rr, fs, cel, circle, ellipse, UI_FONT, outlinedText } from './gfx.js';
import { Scene } from './scene.js';

export const RAIL = 1060; // Radaufstandslinie Schiene
export const PLATFORM_Y = RAIL - 98; // Oberkante Bahnsteig
// Straße: hinterer Gehweg (Häuser), Fahrbahn, Bordstein, vorderer Gehweg (Wartende)
export const ROAD = { back: 950, top: 962, y: 1014, curb: 1024, wait: 1064 };
export const CATENARY_Y = 852; // Fahrdraht (DE/AT/CH)

const S = Object.create(Scene.prototype);
export function setStationName(name) { S.stationName = name; }
setStationName('RAID JUNCTION');

function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
}

// ------------------------------------------------------------------------------------------
// Farbpaletten
// ------------------------------------------------------------------------------------------
export const THEMES = {
  DE: { platform: '#cfcdc6', platformDark: '#b9b7b0', line: '#f4f4f0', grass: '#8cbf63', glow: ['rgba(220,235,255,0)', 'rgba(220,235,255,0.3)', 'rgba(150,200,140,0.5)'], electric: true },
  AT: { platform: '#d3cfc4', platformDark: '#bdb8ac', line: '#f4f4f0', grass: '#86bb5c', glow: ['rgba(225,240,255,0)', 'rgba(225,240,255,0.3)', 'rgba(140,200,130,0.5)'], electric: true },
  CH: { platform: '#d0d0cc', platformDark: '#babab5', line: '#f4f4f0', grass: '#7fc25a', glow: ['rgba(230,245,255,0)', 'rgba(230,245,255,0.32)', 'rgba(130,205,120,0.52)'], electric: true },
  TH: { platform: '#dccfb5', platformDark: '#c6b796', line: '#f2c230', grass: '#8dbf5e', glow: ['rgba(255,236,190,0)', 'rgba(255,236,190,0.35)', 'rgba(160,210,150,0.55)'], electric: false },
};

// ------------------------------------------------------------------------------------------
// Bausteine
// ------------------------------------------------------------------------------------------
function mountains(ctx, x0, x1, base, seed, { far = '#9fb6c8', near = '#86a3b8', snow = true, height = 260 } = {}) {
  for (const [col, h, sd, alpha] of [[far, height, seed, 0.75], [near, height * 0.72, seed + 7, 0.9]]) {
    const r = prng(sd);
    const peaks = [];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x0 - 40, base);
    let x = x0 - 40;
    while (x < x1 + 40) {
      const w = 160 + r() * 220;
      const py = base - h * (0.55 + r() * 0.45);
      peaks.push([x + w / 2, py, w]);
      ctx.lineTo(x + w / 2, py);
      x += w;
      ctx.lineTo(x, base - h * (0.15 + r() * 0.25));
    }
    ctx.lineTo(x1 + 40, base);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(OUTLINE, 0.3); ctx.stroke();
    if (snow) {
      ctx.fillStyle = '#f7fbff';
      for (const [px, py, w] of peaks) {
        const d = Math.min(46, (base - py) * 0.3);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + (w / 2) * (d / (base - py)) * 1.4, py + d);
        ctx.lineTo(px + 6, py + d * 0.7); ctx.lineTo(px - 4, py + d * 0.95);
        ctx.lineTo(px - (w / 2) * (d / (base - py)) * 1.4, py + d);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function hills(ctx, x0, x1, base, seed, color, amp = 60) {
  const r = prng(seed);
  ctx.beginPath();
  ctx.moveTo(x0 - 40, base);
  let x = x0 - 40;
  ctx.lineTo(x, base - amp * 0.4);
  while (x < x1 + 40) {
    const nx = x + 180 + r() * 220;
    ctx.quadraticCurveTo((x + nx) / 2, base - amp * (0.6 + r() * 0.6), nx, base - amp * (0.2 + r() * 0.4));
    x = nx;
  }
  ctx.lineTo(x1 + 40, base);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(OUTLINE, 0.3); ctx.stroke();
}

export function spruce(ctx, x, base, s = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  ctx.beginPath(); rr(ctx, -6, -24, 12, 24, 2); fs(ctx, '#7a5638', 2);
  for (let i = 0; i < 4; i++) {
    const y = -20 - i * 34;
    const w = 52 - i * 10;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(0, y - 58); ctx.lineTo(w, y); ctx.quadraticCurveTo(0, y + 8, -w, y); ctx.closePath();
    cel(ctx, '#2f7a4f', { shadeX: 4, bounds: [-60, y - 70, 70, 90], lw: 2 });
  }
  ctx.restore();
}

function roundTree(ctx, x, base, s = 1, col = '#5d9e4a') {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  ctx.beginPath(); rr(ctx, -7, -60, 14, 60, 3); fs(ctx, '#7a5638', 2);
  ctx.beginPath(); circle(ctx, -24, -78, 30); circle(ctx, 22, -82, 32); circle(ctx, 0, -110, 36); circle(ctx, 0, -70, 30);
  cel(ctx, col, { shadeX: 8, bounds: [-60, -150, 70, 120], lw: 2.2 });
  ctx.restore();
}

/** Satteldachhaus. timber = Fachwerk, shutters = Fensterläden. */
function house(ctx, x, base, w, h, { wall = '#efe3cf', roof = '#a8452f', timber = false, shutters = null, boxes = false, floors = 2, beam = '#5b3a28', balcony = false } = {}) {
  ctx.save();
  ctx.translate(x, base);
  ctx.beginPath(); rr(ctx, 0, -h, w, h, 1); cel(ctx, wall, { shadeX: w * 0.8, bounds: [0, -h - 10, w, h + 20] });
  if (timber) {
    ctx.strokeStyle = beam; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -h + 3); ctx.lineTo(w, -h + 3);
    for (let f = 1; f < floors; f++) { ctx.moveTo(0, -h + (h * f) / floors); ctx.lineTo(w, -h + (h * f) / floors); }
    for (let bx = 4; bx <= w - 4; bx += w / 4) { ctx.moveTo(bx, -h); ctx.lineTo(bx, 0); }
    ctx.moveTo(4, -h + h / floors); ctx.lineTo(4 + w / 4, -h + 4);
    ctx.moveTo(w - 4, -h + h / floors); ctx.lineTo(w - 4 - w / 4, -h + 4);
    ctx.stroke();
  }
  // Fenster
  const fh = h / floors;
  const cols = Math.max(2, Math.round(w / 46));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const cx = ((c + 0.5) * w) / cols;
      const wy = -h + f * fh + fh * 0.28;
      if (f === floors - 1 && c === Math.floor(cols / 2)) {
        ctx.beginPath(); rr(ctx, cx - 11, -fh * 0.62, 22, fh * 0.62, 2); fs(ctx, shade(beam, 0.1), 2);
        continue;
      }
      ctx.beginPath(); rr(ctx, cx - 9, wy, 18, fh * 0.42, 2); fs(ctx, '#3f4a5e', 1.8);
      ctx.beginPath(); ctx.moveTo(cx, wy); ctx.lineTo(cx, wy + fh * 0.42); ctx.moveTo(cx - 9, wy + fh * 0.2); ctx.lineTo(cx + 9, wy + fh * 0.2); ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = 1.6; ctx.stroke();
      if (shutters) { ctx.beginPath(); rr(ctx, cx - 16, wy, 6, fh * 0.42, 1); rr(ctx, cx + 10, wy, 6, fh * 0.42, 1); fs(ctx, shutters, 1.4); }
      if (boxes) {
        ctx.beginPath(); rr(ctx, cx - 12, wy + fh * 0.42, 24, 6, 2); fs(ctx, '#7a4a2a', 1.4);
        ctx.fillStyle = '#e0383b'; for (let i = 0; i < 4; i++) { ctx.beginPath(); circle(ctx, cx - 9 + i * 6, wy + fh * 0.42 - 1, 3); ctx.fill(); }
      }
    }
  }
  if (balcony) {
    const by = -h + fh * 0.98;
    ctx.beginPath(); rr(ctx, -6, by, w + 12, 8, 2); fs(ctx, '#8a5a34', 1.8);
    ctx.strokeStyle = '#6a4228'; ctx.lineWidth = 2;
    ctx.beginPath(); for (let bx = -2; bx < w + 6; bx += 8) { ctx.moveTo(bx, by); ctx.lineTo(bx, by - 14); } ctx.moveTo(-6, by - 14); ctx.lineTo(w + 6, by - 14); ctx.stroke();
  }
  // Dach
  const ov = 12;
  const rh = h * 0.55;
  ctx.beginPath(); ctx.moveTo(-ov, -h + 2); ctx.lineTo(w / 2, -h - rh); ctx.lineTo(w + ov, -h + 2); ctx.closePath();
  cel(ctx, roof, { shadeX: w / 2, bounds: [-ov, -h - rh - 4, w + ov * 2, rh + 10] });
  ctx.restore();
}

function chimney(ctx, x, y) {
  ctx.beginPath(); rr(ctx, x, y, 12, 26, 1); fs(ctx, '#8a4a3a', 1.8);
}

/** Zwiebelturm-Kirche (Österreich). */
function onionChurch(ctx, x, base, s = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  // Kirchenschiff
  ctx.beginPath(); rr(ctx, 26, -110, 150, 110, 1); cel(ctx, '#f4efe4', { shadeX: 140, bounds: [26, -120, 150, 130] });
  ctx.beginPath(); ctx.moveTo(18, -108); ctx.lineTo(100, -160); ctx.lineTo(184, -108); ctx.closePath(); cel(ctx, '#8b3a2b', { shadeX: 100, bounds: [18, -170, 170, 70] });
  for (const wx of [70, 110, 150]) { ctx.beginPath(); ctx.moveTo(wx - 8, -30); ctx.lineTo(wx - 8, -72); ctx.arc(wx, -72, 8, Math.PI, 0); ctx.lineTo(wx + 8, -30); ctx.closePath(); fs(ctx, '#4b5a72', 1.8); }
  // Turm
  ctx.beginPath(); rr(ctx, -28, -200, 56, 200, 1); cel(ctx, '#f7f2e7', { shadeX: 12, bounds: [-28, -210, 56, 220] });
  ctx.beginPath(); circle(ctx, 0, -168, 15); fs(ctx, '#fdf8ea', 2);
  ctx.beginPath(); ctx.moveTo(0, -168); ctx.lineTo(0, -178); ctx.moveTo(0, -168); ctx.lineTo(7, -164); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, -110); ctx.lineTo(-8, -136); ctx.arc(0, -136, 8, Math.PI, 0); ctx.lineTo(8, -110); ctx.closePath(); fs(ctx, '#4b5a72', 1.8);
  // Zwiebelhaube
  ctx.beginPath();
  ctx.moveTo(-32, -200);
  ctx.bezierCurveTo(-46, -226, -16, -238, -8, -262);
  ctx.quadraticCurveTo(0, -270, 8, -262);
  ctx.bezierCurveTo(16, -238, 46, -226, 32, -200);
  ctx.closePath();
  cel(ctx, '#3f7a5c', { shadeX: 6, bounds: [-50, -280, 60, 90] });
  ctx.beginPath(); ctx.ellipse(0, -274, 7, 10, 0, 0, Math.PI * 2); fs(ctx, '#3f7a5c', 1.8);
  ctx.beginPath(); ctx.moveTo(0, -284); ctx.lineTo(0, -310); ctx.moveTo(-8, -300); ctx.lineTo(8, -300); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#e6b53d'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.restore();
}

/** Schweizer Fahne am Mast. */
function swissFlag(ctx, x, base, s = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  ctx.beginPath(); rr(ctx, -3, -190, 6, 190, 2); fs(ctx, '#e8e8e8', 1.8);
  ctx.beginPath(); circle(ctx, 0, -192, 5); fs(ctx, '#e6b53d', 1.6);
  ctx.beginPath(); rr(ctx, 3, -184, 52, 52, 2); fs(ctx, '#d52b1e', 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(3 + 21, -184 + 10, 10, 32);
  ctx.fillRect(3 + 10, -184 + 21, 32, 10);
  ctx.restore();
}

/** Kuh auf der Weide (mit Glocke). */
export function cow(ctx, x, base, s = 1, dir = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s * dir, s);
  for (const lx of [-34, -20, 22, 34]) { ctx.beginPath(); rr(ctx, lx - 4, -34, 9, 34, 3); fs(ctx, '#f6f2ea', 1.8); ctx.beginPath(); rr(ctx, lx - 4, -6, 9, 6, 2); fs(ctx, '#3a3238', 1.4); }
  ctx.beginPath(); rr(ctx, -46, -74, 92, 46, 20); fs(ctx, '#fbf8f1', 2.4);
  ctx.save(); ctx.beginPath(); rr(ctx, -46, -74, 92, 46, 20); ctx.clip();
  ctx.fillStyle = '#5a3a2a';
  ctx.beginPath(); ellipse(ctx, -14, -62, 18, 12, 0.3); ctx.fill();
  ctx.beginPath(); ellipse(ctx, 24, -44, 14, 10, -0.2); ctx.fill();
  ctx.restore();
  ctx.beginPath(); rr(ctx, -46, -74, 92, 46, 20); fs(ctx, null, 2.4);
  ctx.beginPath(); ctx.moveTo(46, -54); ctx.quadraticCurveTo(58, -40, 52, -20); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  // Kopf links
  ctx.beginPath(); rr(ctx, -76, -88, 36, 40, 14); fs(ctx, '#fbf8f1', 2.4);
  ctx.beginPath(); rr(ctx, -80, -64, 30, 18, 9); fs(ctx, '#f0b8b0', 2);
  ctx.fillStyle = OUTLINE; ctx.beginPath(); circle(ctx, -66, -76, 3); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-62, -88); ctx.quadraticCurveTo(-60, -100, -52, -100); ctx.moveTo(-50, -86); ctx.quadraticCurveTo(-44, -96, -38, -94); ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); rr(ctx, -54, -52, 10, 12, 3); fs(ctx, '#e6b53d', 1.6);
  ctx.restore();
}

// ---- Thailand: Tempel und Buddha-Statue ------------------------------------------------------

/** Thailändischer Tempel (Wat): weißer Sockel, gestaffeltes rot-goldenes Dach mit Chofa. */
function thaiTemple(ctx, x, base, s = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  const w = 300;
  // Stufensockel
  ctx.beginPath(); rr(ctx, -16, -22, w + 32, 22, 2); fs(ctx, '#f4efe6', 2.2);
  ctx.beginPath(); rr(ctx, -4, -36, w + 8, 16, 2); fs(ctx, '#ece5d8', 2);
  // Wände mit Säulen
  ctx.beginPath(); rr(ctx, 10, -150, w - 20, 116, 1); cel(ctx, '#fbf7ef', { shadeX: w * 0.8, bounds: [0, -160, w, 140] });
  for (let i = 0; i < 6; i++) {
    const px = 18 + (i * (w - 44)) / 5;
    ctx.beginPath(); rr(ctx, px, -150, 10, 116, 2); fs(ctx, '#f6e7c4', 1.6);
    ctx.beginPath(); rr(ctx, px - 3, -156, 16, 8, 2); fs(ctx, '#e6b53d', 1.6);
  }
  // Tür und Fenster (rot mit Gold)
  const door = (cx, wd, hh) => { ctx.beginPath(); ctx.moveTo(cx - wd / 2, -36); ctx.lineTo(cx - wd / 2, -36 - hh); ctx.lineTo(cx, -36 - hh - 18); ctx.lineTo(cx + wd / 2, -36 - hh); ctx.lineTo(cx + wd / 2, -36); ctx.closePath(); fs(ctx, '#a8322a', 2); ctx.beginPath(); ctx.moveTo(cx, -36); ctx.lineTo(cx, -36 - hh); ctx.strokeStyle = '#e6b53d'; ctx.lineWidth = 2; ctx.stroke(); };
  door(w / 2, 46, 64);
  door(w / 2 - 82, 26, 40);
  door(w / 2 + 82, 26, 40);
  // Dach: drei Ebenen
  S.thaiRoof(ctx, -24, -150, w + 48, 64, '#c4392e');
  ctx.beginPath(); rr(ctx, 50, -230, w - 100, 40, 1); fs(ctx, '#fbf7ef', 2);
  S.thaiGable(ctx, 46, -214, w - 92, 120);
  // Naga-Treppenwangen
  for (const d of [-1, 1]) {
    const sx = w / 2 + d * 40;
    ctx.beginPath(); ctx.moveTo(sx, -2); ctx.quadraticCurveTo(sx + d * 6, -30, sx + d * 2, -40); ctx.quadraticCurveTo(sx + d * 14, -52, sx + d * 20, -40);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#2f8f6a'; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.restore();
}

/** Sitzende Buddha-Statue (Meditationshaltung) auf Lotus-Sockel. Ruhig und würdevoll dargestellt. */
function buddha(ctx, x, base, s = 1) {
  const G = '#e2b13c';
  const GD = '#b9892a';
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  // Sockel (mehrstufig)
  ctx.beginPath(); rr(ctx, -70, -26, 140, 26, 3); fs(ctx, '#f3ede2', 2.2);
  ctx.beginPath(); rr(ctx, -58, -46, 116, 22, 3); fs(ctx, '#ece3d2', 2);
  ctx.fillStyle = '#c4392e'; ctx.fillRect(-56, -38, 112, 5);
  // Lotusblüte
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath(); ctx.ellipse(i * 15, -54, 9, 14, i * 0.12, 0, Math.PI * 2); fs(ctx, '#f1c9b8', 1.6);
  }
  // Gekreuzte Beine
  ctx.beginPath(); ctx.ellipse(0, -66, 52, 16, 0, 0, Math.PI * 2); cel(ctx, G, { shadeX: 18, bounds: [-60, -90, 80, 40] });
  // Oberkörper mit Robe
  ctx.beginPath();
  ctx.moveTo(-34, -70); ctx.quadraticCurveTo(-40, -110, -26, -132); ctx.lineTo(26, -132); ctx.quadraticCurveTo(40, -110, 34, -70); ctx.closePath();
  cel(ctx, G, { shadeX: 10, bounds: [-40, -140, 60, 80] });
  ctx.beginPath(); ctx.moveTo(-24, -132); ctx.quadraticCurveTo(0, -104, 30, -74); ctx.strokeStyle = GD; ctx.lineWidth = 2.4; ctx.stroke();
  // Hände im Schoß (Meditationsgeste)
  ctx.beginPath(); ctx.ellipse(0, -74, 18, 7, 0, 0, Math.PI * 2); fs(ctx, G, 1.8);
  // Arme
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 28, -126); ctx.quadraticCurveTo(d * 40, -96, d * 14, -76); ctx.strokeStyle = GD; ctx.lineWidth = 2; ctx.stroke(); }
  // Hals und Kopf
  ctx.beginPath(); rr(ctx, -8, -142, 16, 14, 4); fs(ctx, G, 1.8);
  ctx.beginPath(); ctx.ellipse(0, -160, 19, 22, 0, 0, Math.PI * 2); cel(ctx, G, { shadeX: 7, bounds: [-20, -185, 30, 50] });
  // lange Ohrläppchen
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 20, -154, 4, 11, 0, 0, Math.PI * 2); fs(ctx, G, 1.6); }
  // Haarlocken
  ctx.fillStyle = GD;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); circle(ctx, -14 + i * 3.5, -175 + j * 5 - Math.abs(i - 4) * 0.6, 1.7); ctx.fill(); }
  // Ushnisha mit Flammenspitze
  ctx.beginPath(); ctx.ellipse(0, -183, 9, 6, 0, 0, Math.PI * 2); fs(ctx, G, 1.6);
  ctx.beginPath(); ctx.moveTo(-5, -187); ctx.quadraticCurveTo(-2, -200, 0, -214); ctx.quadraticCurveTo(2, -200, 5, -187); ctx.closePath(); fs(ctx, G, 1.6);
  // ruhiges Gesicht: geschlossene Augen, leichtes Lächeln
  ctx.strokeStyle = '#7a5a1e'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-7, -161, 4, 0.2, Math.PI - 0.2); ctx.moveTo(11, -161); ctx.arc(7, -161, 4, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -150, 5, 0.4, Math.PI - 0.4); ctx.stroke();
  ctx.restore();
}

/** Geisterhäuschen (San Phra Phum) mit Blumengirlanden. */
function spiritHouse(ctx, x, base, s = 1) {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);
  ctx.beginPath(); rr(ctx, -5, -80, 10, 80, 2); fs(ctx, '#f1ead8', 1.8);
  ctx.beginPath(); rr(ctx, -28, -86, 56, 8, 2); fs(ctx, '#e6b53d', 1.8);
  ctx.beginPath(); rr(ctx, -20, -124, 40, 38, 2); fs(ctx, '#f6efe0', 2);
  ctx.beginPath(); rr(ctx, -7, -116, 14, 30, 2); fs(ctx, '#a8322a', 1.6);
  ctx.beginPath(); ctx.moveTo(-30, -122); ctx.lineTo(0, -156); ctx.lineTo(30, -122); ctx.closePath(); fs(ctx, '#c4392e', 2);
  ctx.beginPath(); ctx.moveTo(0, -156); ctx.quadraticCurveTo(4, -168, 12, -170); ctx.strokeStyle = '#e6b53d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#f29f3a'; for (let i = 0; i < 6; i++) { ctx.beginPath(); circle(ctx, -18 + i * 7, -84, 3); ctx.fill(); }
  ctx.restore();
}

// ---- Bahnhofsgebäude ------------------------------------------------------------------------

/** Deutsches Backstein-Empfangsgebäude mit Uhrturm. */
function stationDE(ctx, cx, base) {
  const w = 420;
  const x = cx - w / 2;
  ctx.save();
  ctx.translate(x, base);
  const brick = '#b4533c';
  ctx.beginPath(); rr(ctx, 0, -150, w, 150, 1); cel(ctx, brick, { shadeX: w * 0.82, bounds: [0, -160, w, 170] });
  ctx.save(); ctx.beginPath(); rr(ctx, 0, -150, w, 150, 1); ctx.clip();
  ctx.strokeStyle = rgba('#6e2a1d', 0.35); ctx.lineWidth = 1;
  for (let yy = -146; yy < 0; yy += 8) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#efe6d6'; ctx.fillRect(0, -84, w, 7); ctx.fillRect(0, -150, w, 8);
  for (let i = 0; i < 6; i++) {
    const wx = 34 + i * 70;
    if (i === 2 || i === 3) continue;
    ctx.beginPath(); ctx.moveTo(wx - 14, -14); ctx.lineTo(wx - 14, -54); ctx.arc(wx, -54, 14, Math.PI, 0); ctx.lineTo(wx + 14, -14); ctx.closePath(); fs(ctx, '#3f4a5e', 2);
    ctx.beginPath(); rr(ctx, wx - 12, -136, 24, 36, 2); fs(ctx, '#3f4a5e', 1.8);
  }
  // Portal
  ctx.beginPath(); ctx.moveTo(w / 2 - 40, 0); ctx.lineTo(w / 2 - 40, -70); ctx.arc(w / 2, -70, 40, Math.PI, 0); ctx.lineTo(w / 2 + 40, 0); ctx.closePath(); fs(ctx, '#efe6d6', 2.2);
  ctx.beginPath(); ctx.moveTo(w / 2 - 30, 0); ctx.lineTo(w / 2 - 30, -70); ctx.arc(w / 2, -70, 30, Math.PI, 0); ctx.lineTo(w / 2 + 30, 0); ctx.closePath(); fs(ctx, '#4a3328', 2);
  // Dach
  ctx.beginPath(); ctx.moveTo(-14, -148); ctx.lineTo(30, -196); ctx.lineTo(w - 30, -196); ctx.lineTo(w + 14, -148); ctx.closePath(); cel(ctx, '#4f5864', { shadeX: w * 0.7, bounds: [-14, -200, w + 30, 60] });
  // Uhrturm
  ctx.beginPath(); rr(ctx, w / 2 - 34, -270, 68, 120, 1); cel(ctx, brick, { shadeX: w / 2 + 12, bounds: [w / 2 - 34, -280, 68, 140] });
  ctx.beginPath(); circle(ctx, w / 2, -232, 22); fs(ctx, '#fdfaf0', 2.4);
  ctx.beginPath(); ctx.moveTo(w / 2, -232); ctx.lineTo(w / 2, -248); ctx.moveTo(w / 2, -232); ctx.lineTo(w / 2 + 10, -226); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w / 2 - 42, -268); ctx.lineTo(w / 2, -320); ctx.lineTo(w / 2 + 42, -268); ctx.closePath(); cel(ctx, '#4f5864', { shadeX: w / 2, bounds: [w / 2 - 42, -322, 84, 56] });
  ctx.restore();
}

/** Österreichisches Bahnhofsgebäude in Schönbrunner Gelb mit weißen Lisenen. */
function stationAT(ctx, cx, base) {
  const w = 430;
  const x = cx - w / 2;
  ctx.save();
  ctx.translate(x, base);
  const yel = '#f1c74f';
  ctx.beginPath(); rr(ctx, -6, -16, w + 12, 16, 2); fs(ctx, '#cfc7b6', 2);
  ctx.beginPath(); rr(ctx, 0, -158, w, 144, 1); cel(ctx, yel, { shadeX: w * 0.82, bounds: [0, -170, w, 170] });
  for (let i = 0; i <= 6; i++) { ctx.beginPath(); rr(ctx, i * (w / 6) - 5, -158, 10, 142, 1); fs(ctx, '#fbf6e8', 1.6); }
  ctx.fillStyle = '#fbf6e8'; ctx.fillRect(0, -92, w, 8);
  for (let i = 0; i < 6; i++) {
    const wx = (i + 0.5) * (w / 6);
    ctx.beginPath(); rr(ctx, wx - 14, -144, 28, 40, 2); fs(ctx, '#46566c', 1.8);
    ctx.beginPath(); rr(ctx, wx - 18, -150, 36, 7, 2); fs(ctx, '#fbf6e8', 1.6);
    if (i === 2 || i === 3) continue;
    ctx.beginPath(); rr(ctx, wx - 14, -74, 28, 48, 2); fs(ctx, '#46566c', 1.8);
    ctx.beginPath(); rr(ctx, wx - 20, -74, 6, 48, 1); rr(ctx, wx + 14, -74, 6, 48, 1); fs(ctx, '#3f6e4a', 1.4);
  }
  ctx.beginPath(); rr(ctx, w / 2 - 50, -80, 100, 66, 3); fs(ctx, '#5a3e2e', 2.2);
  ctx.beginPath(); ctx.moveTo(w / 2, -80); ctx.lineTo(w / 2, -14); ctx.strokeStyle = shade('#5a3e2e', 0.3); ctx.lineWidth = 2; ctx.stroke();
  // Walmdach
  ctx.beginPath(); ctx.moveTo(-16, -156); ctx.lineTo(40, -206); ctx.lineTo(w - 40, -206); ctx.lineTo(w + 16, -156); ctx.closePath(); cel(ctx, '#9b3d2a', { shadeX: w * 0.7, bounds: [-16, -210, w + 32, 60] });
  // Dachgaube mit Uhr
  ctx.beginPath(); rr(ctx, w / 2 - 34, -238, 68, 46, 2); fs(ctx, yel, 2);
  ctx.beginPath(); circle(ctx, w / 2, -215, 16); fs(ctx, '#fdfaf0', 2.2);
  ctx.beginPath(); ctx.moveTo(w / 2, -215); ctx.lineTo(w / 2, -227); ctx.moveTo(w / 2, -215); ctx.lineTo(w / 2 + 8, -211); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w / 2 - 42, -236); ctx.lineTo(w / 2, -262); ctx.lineTo(w / 2 + 42, -236); ctx.closePath(); fs(ctx, '#9b3d2a', 2);
  ctx.restore();
}

/** Schweizer Chalet-Bahnhof: Steinsockel, Holz-Obergeschoss, Geranien, weites Dach. */
function stationCH(ctx, cx, base) {
  const w = 400;
  const x = cx - w / 2;
  ctx.save();
  ctx.translate(x, base);
  ctx.beginPath(); rr(ctx, 0, -86, w, 86, 1); cel(ctx, '#ece8df', { shadeX: w * 0.82, bounds: [0, -90, w, 100] });
  ctx.beginPath(); rr(ctx, 0, -164, w, 80, 1); cel(ctx, '#a8703f', { shadeX: w * 0.82, bounds: [0, -170, w, 90] });
  ctx.strokeStyle = rgba('#5b3a20', 0.45); ctx.lineWidth = 1.4;
  ctx.beginPath(); for (let yy = -160; yy < -86; yy += 9) { ctx.moveTo(0, yy); ctx.lineTo(w, yy); } ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const wx = (i + 0.5) * (w / 5);
    ctx.beginPath(); rr(ctx, wx - 13, -150, 26, 32, 2); fs(ctx, '#46566c', 1.8);
    ctx.beginPath(); rr(ctx, wx - 22, -150, 8, 32, 1); rr(ctx, wx + 14, -150, 8, 32, 1); fs(ctx, '#3f6e4a', 1.4);
    ctx.beginPath(); rr(ctx, wx - 18, -118, 36, 8, 2); fs(ctx, '#7a4a2a', 1.4);
    ctx.fillStyle = '#e0383b'; for (let j = 0; j < 5; j++) { ctx.beginPath(); circle(ctx, wx - 14 + j * 7, -120, 3.4); ctx.fill(); }
    ctx.fillStyle = '#4f9a4a'; for (let j = 0; j < 4; j++) { ctx.beginPath(); circle(ctx, wx - 10 + j * 7, -114, 2.4); ctx.fill(); }
    if (i === 2) { ctx.beginPath(); rr(ctx, wx - 26, -76, 52, 76, 2); fs(ctx, '#6a4426', 2); continue; }
    ctx.beginPath(); rr(ctx, wx - 16, -70, 32, 40, 2); fs(ctx, '#46566c', 1.8);
  }
  // Weit überstehendes Satteldach mit Zierbrettern
  ctx.beginPath(); ctx.moveTo(-40, -158); ctx.lineTo(w / 2, -236); ctx.lineTo(w + 40, -158); ctx.lineTo(w + 40, -150); ctx.lineTo(-40, -150); ctx.closePath();
  cel(ctx, '#5c4230', { shadeX: w / 2, bounds: [-40, -240, w + 80, 90] });
  ctx.beginPath(); ctx.moveTo(-40, -152); ctx.lineTo(w / 2, -228); ctx.lineTo(w + 40, -152); ctx.strokeStyle = '#efe3c8'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); circle(ctx, w / 2, -192, 16); fs(ctx, '#fdfaf0', 2.2);
  ctx.beginPath(); ctx.moveTo(w / 2, -192); ctx.lineTo(w / 2, -204); ctx.moveTo(w / 2, -192); ctx.lineTo(w / 2 + 8, -188); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

// ---- Straßen-Requisiten -----------------------------------------------------------------------

function streetLamp(ctx, x, base, col = '#3f4652') {
  ctx.beginPath(); rr(ctx, x - 3, base - 160, 6, 160, 2); fs(ctx, col, 1.8);
  ctx.beginPath(); ctx.moveTo(x, base - 156); ctx.quadraticCurveTo(x + 4, base - 172, x + 26, base - 170); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); rr(ctx, x + 18, base - 172, 22, 8, 3); fs(ctx, '#fff4c4', 1.8);
}

/** Haltestellenschild ("H") am Mast. */
function busStopSign(ctx, x, base, country) {
  ctx.beginPath(); rr(ctx, x - 3, base - 150, 6, 150, 2); fs(ctx, '#8a9098', 1.8);
  if (country === 'CH') {
    ctx.beginPath(); rr(ctx, x - 22, base - 176, 44, 34, 4); fs(ctx, '#f6d21c', 2.2);
    outlinedText(ctx, 'H', x, base - 149, { size: 26, color: '#1d2233', stroke: '#f6d21c', lw: 0, weight: 900 });
  } else if (country === 'TH') {
    ctx.beginPath(); rr(ctx, x - 24, base - 178, 48, 36, 4); fs(ctx, '#2d5fae', 2.2);
    outlinedText(ctx, 'BUS', x, base - 153, { size: 17, color: '#ffffff', stroke: '#2d5fae', lw: 0, weight: 900 });
  } else {
    ctx.beginPath(); circle(ctx, x, base - 166, 22); fs(ctx, '#f6d21c', 2.2);
    ctx.beginPath(); circle(ctx, x, base - 166, 17); ctx.strokeStyle = '#2e8b57'; ctx.lineWidth = 3; ctx.stroke();
    outlinedText(ctx, 'H', x, base - 157, { size: 24, color: '#2e8b57', stroke: '#f6d21c', lw: 0, weight: 900 });
  }
}

/** Wartehäuschen mit Stationsnamen. */
function shelter(ctx, cx, base, country) {
  const w = 230;
  const x = cx - w / 2;
  const frame = country === 'TH' ? '#2d5fae' : country === 'CH' ? '#5a5f66' : country === 'AT' ? '#a8322a' : '#4a5260';
  ctx.beginPath(); rr(ctx, x, base - 118, w, 104, 2); fs(ctx, 'rgba(200,230,245,0.45)', 2);
  ctx.beginPath(); rr(ctx, x + 6, base - 118, 6, 118, 1); rr(ctx, x + w - 12, base - 118, 6, 118, 1); fs(ctx, frame, 1.6);
  if (country === 'TH') {
    S.thaiRoof(ctx, x - 14, base - 120, w + 28, 40, '#c4392e');
  } else {
    ctx.beginPath(); rr(ctx, x - 12, base - 132, w + 24, 16, 3); fs(ctx, frame, 2);
  }
  ctx.beginPath(); rr(ctx, x + 24, base - 46, w - 48, 8, 2); fs(ctx, '#8a5a34', 1.6);
  ctx.beginPath(); rr(ctx, x + 30, base - 38, 5, 38, 1); rr(ctx, x + w - 35, base - 38, 5, 38, 1); fs(ctx, '#555', 1.2);
  S.stationSignBoard(ctx, x + 40, base - 112, w - 80, 40);
}

// ------------------------------------------------------------------------------------------
// Kulisse (statische Ebene)
// ------------------------------------------------------------------------------------------

/** Zeichnet Bahnhof oder Haltestelle über die volle Breite W. */
export function drawScenery(ctx, W, country, ground) {
  const road = ground === 'road';
  const base = road ? ROAD.back : PLATFORM_Y;
  const th = THEMES[country] || THEMES.TH;

  // Hintergrund (Berge, Hügel, Häuser)
  if (country === 'AT' || country === 'CH') {
    mountains(ctx, 0, W, base - 30, country === 'CH' ? 11 : 5, country === 'CH' ? { height: 300 } : { far: '#a3b5c4', near: '#8aa2b4', height: 250 });
    hills(ctx, 0, W, base, country === 'CH' ? 3 : 9, th.grass, 70);
  } else if (country === 'DE') {
    hills(ctx, 0, W, base, 4, '#a5c98a', 90);
    hills(ctx, 0, W, base, 8, th.grass, 50);
  }

  if (road) drawStreetScene(ctx, W, country, base);
  else drawStationScene(ctx, W, country, base, th);
}

function drawStationScene(ctx, W, country, P, th) {
  const prop = (fn, x, s) => { ctx.save(); ctx.translate(x, P + 2); ctx.scale(s, s); fn(); ctx.restore(); };
  if (country === 'TH') {
    const trees = [[0.36, 'palm', 0.5, -1], [0.7, 'palm', 0.52, 1], [0.83, 'banana', 0.46], [0.97, 'palm', 0.5, -1]];
    for (const [fx, kind, sc, dir] of trees) {
      if (kind === 'palm') S.palm(ctx, W * fx, P, sc, dir); else S.bananaTree(ctx, W * fx, P, sc);
    }
    // Tempel und Buddha-Statue neben dem Bahnhof
    thaiTemple(ctx, W * 0.02, P, 0.78);
    buddha(ctx, W * 0.205, P, 0.92);
    ctx.save(); ctx.translate(W * 0.56, P); ctx.scale(0.62, 0.62); S.stationBuilding(ctx, -320, 0, 640); ctx.restore();
  } else {
    if (country === 'DE') {
      house(ctx, W * 0.02, P, 150, 120, { timber: true, wall: '#f1e6cf', roof: '#a8452f' });
      house(ctx, W * 0.115, P, 120, 100, { timber: true, wall: '#efe0c4', roof: '#8e3c2a', beam: '#4a3020' });
      roundTree(ctx, W * 0.2, P, 0.9);
      roundTree(ctx, W * 0.38, P, 0.8, '#6aa84f');
      stationDE(ctx, W * 0.56, P);
      roundTree(ctx, W * 0.74, P, 0.85);
      house(ctx, W * 0.86, P, 140, 110, { timber: true, wall: '#f4ead6', roof: '#a8452f' });
    } else if (country === 'AT') {
      onionChurch(ctx, W * 0.06, P, 0.85);
      spruce(ctx, W * 0.2, P, 0.9);
      spruce(ctx, W * 0.37, P, 0.8);
      stationAT(ctx, W * 0.56, P);
      spruce(ctx, W * 0.74, P, 0.85);
      house(ctx, W * 0.86, P, 150, 110, { wall: '#f6efe0', roof: '#8e3c2a', shutters: '#3f6e4a', boxes: true });
    } else {
      house(ctx, W * 0.03, P, 150, 110, { wall: '#a8703f', roof: '#5c4230', shutters: '#3f6e4a', boxes: true, balcony: true, beam: '#5b3a20' });
      swissFlag(ctx, W * 0.16, P, 0.9);
      spruce(ctx, W * 0.22, P, 0.85);
      cow(ctx, W * 0.425, P - 2, 0.62, -1);
      stationCH(ctx, W * 0.56, P);
      spruce(ctx, W * 0.74, P, 0.85);
      house(ctx, W * 0.86, P, 140, 110, { wall: '#a8703f', roof: '#5c4230', shutters: '#a8322a', boxes: true, balcony: true });
    }
    // Oberleitungsmasten
    for (let mx = 140; mx < W; mx += 460) catenaryMast(ctx, mx, P, false);
  }

  // Bahnsteig
  ctx.beginPath(); rr(ctx, -12, P, W + 24, RAIL - 4 - P, 3); ctx.fillStyle = th.platform; ctx.fill();
  ctx.fillStyle = th.platformDark; ctx.fillRect(-10, P + 12, W + 20, RAIL - 18 - P);
  ctx.strokeStyle = 'rgba(90,70,50,0.3)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); for (let bx = 20; bx < W; bx += 46) { ctx.moveTo(bx, P + 12); ctx.lineTo(bx, RAIL - 6); } ctx.stroke();
  ctx.fillStyle = th.line; ctx.fillRect(-10, P + 4, W + 20, 5);
  ctx.beginPath(); rr(ctx, -12, P, W + 24, RAIL - 4 - P, 3); fs(ctx, null, 2.2);

  // Requisiten
  if (country === 'TH') {
    prop(() => S.plant(ctx, 0, 0, 1), W * 0.38, 0.55);
    prop(() => S.plant(ctx, 0, 0, 1), W * 0.74, 0.55);
    prop(() => S.bench(ctx, 0, 0), W * 0.62 + 120, 0.55);
    prop(() => S.foodCartDraw(ctx, 0, 0), W * 0.92, 0.6);
  } else {
    prop(() => S.bench(ctx, 0, 0), W * 0.09, 0.55);
    prop(() => S.bench(ctx, 0, 0), W * 0.62 + 120, 0.55);
    if (country === 'CH') prop(() => flowerTub(ctx), W * 0.38, 0.8);
    else prop(() => flowerTub(ctx), W * 0.38, 0.7);
  }
  // Stationsschild
  const sx = W * 0.78;
  ctx.beginPath(); rr(ctx, sx + 16, P - 92, 6, 92, 2); rr(ctx, sx + 136, P - 92, 6, 92, 2); fs(ctx, '#3f4148', 1.8);
  S.stationSignBoard(ctx, sx, P - 154, 158, 66);
}

function flowerTub(ctx) {
  ctx.beginPath(); ctx.moveTo(-30, -40); ctx.lineTo(30, -40); ctx.lineTo(24, 0); ctx.lineTo(-24, 0); ctx.closePath(); cel(ctx, '#8a5a34', { shadeX: 10, bounds: [-30, -40, 60, 40] });
  ctx.beginPath(); circle(ctx, -14, -50, 16); circle(ctx, 12, -52, 16); circle(ctx, 0, -62, 14); fs(ctx, '#4f9a4a', 2);
  ctx.fillStyle = '#e0383b';
  for (const [fx, fy] of [[-18, -56], [-4, -66], [10, -60], [18, -48], [-8, -46], [4, -52]]) { ctx.beginPath(); circle(ctx, fx, fy, 4); ctx.fill(); }
}

function drawStreetScene(ctx, W, country, B) {
  if (country === 'TH') {
    thaiTemple(ctx, W * 0.02, B, 0.78);
    buddha(ctx, W * 0.205, B, 0.92);
    S.palm(ctx, W * 0.31, B, 0.5, 1);
    shophouses(ctx, W * 0.42, B, 4);
    S.palm(ctx, W * 0.72, B, 0.5, -1);
    spiritHouse(ctx, W * 0.8, B, 0.8);
    ctx.save(); ctx.translate(W * 0.9, B); ctx.scale(0.6, 0.6); S.foodCartDraw(ctx, 0, 0); ctx.restore();
  } else if (country === 'DE') {
    house(ctx, W * 0.01, B, 150, 130, { timber: true, wall: '#f1e6cf', roof: '#a8452f' });
    house(ctx, W * 0.1, B, 130, 110, { timber: true, wall: '#efe0c4', roof: '#8e3c2a', beam: '#4a3020' });
    roundTree(ctx, W * 0.2, B, 0.9);
    house(ctx, W * 0.42, B, 170, 140, { wall: '#e8dcc8', roof: '#6a4a3a', shutters: null, floors: 3 });
    house(ctx, W * 0.52, B, 140, 120, { timber: true, wall: '#f4ead6', roof: '#a8452f' });
    roundTree(ctx, W * 0.64, B, 0.85, '#6aa84f');
    house(ctx, W * 0.74, B, 150, 130, { wall: '#d9c7a8', roof: '#4f5864', floors: 3 });
    house(ctx, W * 0.86, B, 140, 115, { timber: true, wall: '#f1e6cf', roof: '#a8452f' });
  } else if (country === 'AT') {
    onionChurch(ctx, W * 0.04, B, 0.85);
    spruce(ctx, W * 0.18, B, 0.85);
    house(ctx, W * 0.42, B, 160, 120, { wall: '#f1c74f', roof: '#9b3d2a', shutters: '#3f6e4a', boxes: true });
    house(ctx, W * 0.53, B, 140, 110, { wall: '#f6efe0', roof: '#8e3c2a', shutters: '#3f6e4a', boxes: true });
    spruce(ctx, W * 0.65, B, 0.8);
    house(ctx, W * 0.74, B, 150, 120, { wall: '#f6efe0', roof: '#9b3d2a', shutters: '#a8322a', boxes: true, balcony: true, beam: '#5b3a20' });
    spruce(ctx, W * 0.88, B, 0.85);
    spruce(ctx, W * 0.95, B, 0.75);
  } else {
    house(ctx, W * 0.02, B, 150, 110, { wall: '#a8703f', roof: '#5c4230', shutters: '#3f6e4a', boxes: true, balcony: true, beam: '#5b3a20' });
    swissFlag(ctx, W * 0.15, B, 0.9);
    cow(ctx, W * 0.22, B - 2, 0.6, 1);
    house(ctx, W * 0.42, B, 150, 110, { wall: '#ece8df', roof: '#5c4230', shutters: '#a8322a', boxes: true });
    house(ctx, W * 0.53, B, 140, 105, { wall: '#a8703f', roof: '#5c4230', shutters: '#3f6e4a', boxes: true, balcony: true });
    spruce(ctx, W * 0.65, B, 0.85);
    cow(ctx, W * 0.72, B - 2, 0.58, -1);
    house(ctx, W * 0.82, B, 150, 110, { wall: '#ece8df', roof: '#5c4230', shutters: '#3f6e4a', boxes: true });
    spruce(ctx, W * 0.95, B, 0.8);
  }
  for (const fx of [0.33, 0.68]) streetLamp(ctx, W * fx, B + 6);
  // Haltestelle mit Wartehäuschen und Schild
  shelter(ctx, W * 0.82 + (country === 'TH' ? -60 : 0), B + 6, country);
  busStopSign(ctx, W * 0.92, B + 6, country);
}

/** Thailändische Ladenhäuser (Shophouses) mit Markisen. */
function shophouses(ctx, x, base, n) {
  const cols = ['#f2d9a6', '#d9ead3', '#f6e3d2', '#dfe6f2'];
  const aw = ['#2f8f6a', '#c4392e', '#2d5fae', '#e6a23d'];
  for (let i = 0; i < n; i++) {
    const hx = x + i * 92;
    ctx.beginPath(); rr(ctx, hx, base - 150, 92, 150, 1); cel(ctx, cols[i % 4], { shadeX: hx + 76, bounds: [hx, base - 160, 92, 170] });
    ctx.beginPath(); rr(ctx, hx + 14, base - 136, 26, 30, 2); rr(ctx, hx + 52, base - 136, 26, 30, 2); fs(ctx, '#46566c', 1.6);
    ctx.beginPath(); rr(ctx, hx + 10, base - 66, 72, 66, 2); fs(ctx, '#6a5a4a', 1.8);
    ctx.strokeStyle = 'rgba(30,20,20,0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); for (let yy = base - 62; yy < base; yy += 5) { ctx.moveTo(hx + 12, yy); ctx.lineTo(hx + 80, yy); } ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + 2, base - 92); ctx.lineTo(hx + 90, base - 92); ctx.lineTo(hx + 96, base - 70); ctx.lineTo(hx - 4, base - 70); ctx.closePath(); fs(ctx, aw[i % 4], 2);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let sx = hx + 4; sx < hx + 90; sx += 16) ctx.fillRect(sx, base - 90, 7, 18);
  }
  // Stromleitungen
  ctx.strokeStyle = rgba(OUTLINE, 0.6); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x - 20, base - 172); ctx.quadraticCurveTo(x + n * 46, base - 150, x + n * 92 + 20, base - 172); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 20, base - 166); ctx.quadraticCurveTo(x + n * 46, base - 140, x + n * 92 + 20, base - 166); ctx.stroke();
}

// ------------------------------------------------------------------------------------------
// Boden (bewegt sich mit der Kamera, über die ganze Breite)
// ------------------------------------------------------------------------------------------

export function catenaryMast(ctx, x, base = RAIL - 4, tall = true) {
  const top = CATENARY_Y - 26;
  ctx.beginPath(); rr(ctx, x - 4, top, 8, base - top, 1); fs(ctx, '#7c838c', 1.8);
  ctx.beginPath(); ctx.moveTo(x, top + 6); ctx.lineTo(x + 70, top + 6); ctx.moveTo(x, top + 26); ctx.lineTo(x + 70, CATENARY_Y);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4.5; ctx.stroke(); ctx.strokeStyle = '#9aa1aa'; ctx.lineWidth = 2.4; ctx.stroke();
  void tall;
}

/** Gleis bzw. Straße über die ganze Breite. offset = Kameraversatz (für Schwellen/Markierungen). */
export function drawGround(ctx, W, offset, country, ground) {
  if (ground === 'road') {
    const R = ROAD;
    // hinterer Gehweg
    ctx.fillStyle = '#cfcac0'; ctx.fillRect(-10, R.back - 2, W + 20, R.top - R.back + 2);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, R.back - 2); ctx.lineTo(W + 10, R.back - 2); ctx.stroke();
    // Fahrbahn
    ctx.fillStyle = '#6b6e74'; ctx.fillRect(-10, R.top, W + 20, R.curb - R.top);
    ctx.fillStyle = '#5c5f65'; ctx.fillRect(-10, R.top, W + 20, 6);
    const o = ((offset % 90) + 90) % 90;
    ctx.fillStyle = country === 'TH' || country === 'CH' ? '#f2d24a' : '#f4f4f0';
    if (country === 'TH') ctx.fillStyle = '#f4f4f0';
    for (let x = o - 90; x < W + 90; x += 90) ctx.fillRect(x, R.top + 22, 46, 4);
    // Bordstein + vorderer Gehweg
    ctx.fillStyle = '#d9d4ca'; ctx.fillRect(-10, R.curb, W + 20, 1080 - R.curb + 10);
    ctx.fillStyle = country === 'TH' ? '#e9e2d4' : '#c9c4ba';
    if (country === 'TH') {
      // rot-weißer Bordstein (typisch Thailand)
      const o2 = ((offset % 60) + 60) % 60;
      for (let x = o2 - 60; x < W + 60; x += 60) { ctx.fillStyle = '#c4392e'; ctx.fillRect(x, R.curb, 30, 7); ctx.fillStyle = '#f4f4f0'; ctx.fillRect(x + 30, R.curb, 30, 7); }
    } else {
      ctx.fillStyle = '#b9b4aa'; ctx.fillRect(-10, R.curb, W + 20, 7);
    }
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, R.curb); ctx.lineTo(W + 10, R.curb); ctx.stroke();
    ctx.strokeStyle = 'rgba(80,70,60,0.22)'; ctx.lineWidth = 1.2;
    const o3 = ((offset % 40) + 40) % 40;
    ctx.beginPath(); for (let x = o3 - 40; x < W + 40; x += 40) { ctx.moveTo(x, R.curb + 7); ctx.lineTo(x - 10, 1080); } ctx.moveTo(-10, R.curb + 30); ctx.lineTo(W + 10, R.curb + 30); ctx.stroke();
    return;
  }
  ctx.fillStyle = '#9a8f7c';
  ctx.beginPath(); rr(ctx, -10, RAIL + 4, W + 20, 14, 4); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  const o = ((offset % 24) + 24) % 24;
  for (let x = 4 + o - 24; x < W; x += 24) { ctx.beginPath(); rr(ctx, x, RAIL + 3, 14, 8, 2); fs(ctx, '#6e5440', 1.4); }
  ctx.beginPath(); rr(ctx, -10, RAIL - 1, W + 20, 6, 2); fs(ctx, '#b9bec6', 1.8);
}

/** Fahrdraht über die volle Breite (vor der Kulisse, hinter dem Zug). */
export function drawWire(ctx, W) {
  ctx.strokeStyle = rgba(OUTLINE, 0.85); ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-10, CATENARY_Y); ctx.lineTo(W + 10, CATENARY_Y); ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-10, CATENARY_Y - 20); ctx.lineTo(W + 10, CATENARY_Y - 20); ctx.stroke();
}

// ------------------------------------------------------------------------------------------
// Landschaft hinter der Haltestelle (sichtbar beim Mitfahren der Kamera)
// ------------------------------------------------------------------------------------------
const TRACKSIDE = {
  TH: ['palm', 'km', 'banana', 'signal', 'palm', 'spirit', 'palm', 'banana'],
  DE: ['tree', 'km', 'spruce', 'signal', 'tree', 'house', 'spruce', 'tree'],
  AT: ['spruce', 'km', 'spruce', 'signal', 'house', 'spruce', 'church', 'spruce'],
  CH: ['spruce', 'cow', 'spruce', 'signal', 'house', 'km', 'flag', 'spruce'],
};

export function drawTrackside(ctx, x, i, country, ground) {
  const list = TRACKSIDE[country] || TRACKSIDE.TH;
  let kind = list[i % list.length];
  const road = ground === 'road';
  const base = road ? ROAD.back : RAIL - 6;
  if (road && kind === 'signal') kind = 'lamp';
  if (road && kind === 'km') kind = country === 'TH' ? 'spirit' : 'tree';
  if (!road && THEMES[country]?.electric && i % 2 === 0) catenaryMast(ctx, x - 150, RAIL - 4);
  switch (kind) {
    case 'palm': S.palm(ctx, x, base, road ? 0.6 : 0.8, 1); break;
    case 'banana': S.bananaTree(ctx, x, base, 0.75); break;
    case 'spirit': spiritHouse(ctx, x, base, 0.8); break;
    case 'signal': ctx.save(); ctx.translate(x, RAIL - 4); ctx.scale(0.55, 0.55); S.semaphore(ctx, 0, 0); ctx.restore(); break;
    case 'lamp': streetLamp(ctx, x, base + 6); break;
    case 'tree': roundTree(ctx, x, base, 0.85); break;
    case 'spruce': spruce(ctx, x, base, 0.9); break;
    case 'cow': cow(ctx, x, base, 0.6, 1); break;
    case 'flag': swissFlag(ctx, x, base, 0.8); break;
    case 'church': onionChurch(ctx, x - 60, base, 0.6); break;
    case 'house': house(ctx, x - 70, base, 140, 100, country === 'DE' ? { timber: true } : { wall: country === 'CH' ? '#a8703f' : '#f6efe0', roof: country === 'CH' ? '#5c4230' : '#8e3c2a', shutters: '#3f6e4a', boxes: true }); break;
    case 'km': {
      ctx.beginPath(); rr(ctx, x - 14, RAIL - 40, 28, 34, 3); fs(ctx, '#fdfcf7', 2);
      ctx.fillStyle = '#1d2233'; ctx.font = `800 12px ${UI_FONT}`; ctx.textAlign = 'center';
      ctx.fillText('km', x, RAIL - 26); ctx.fillText(String(87 + i), x, RAIL - 12);
      break;
    }
    default:
  }
}

// ------------------------------------------------------------------------------------------
// Countdown-Uhr
// ------------------------------------------------------------------------------------------
export function clockPos(W, ground) {
  const base = ground === 'road' ? ROAD.back : PLATFORM_Y;
  return { x: W * 0.28, y: base - 212, r: 56, base };
}

const CLOCK_COLORS = { TH: '#2f6b55', DE: '#3a3f48', AT: '#3a3f48', CH: '#2b2d33' };

/** Uhr als Countdown. frac = verbleibender Anteil (1 → 0). labels = [läuft, Ankunft]. */
export function drawClock(ctx, W, frac, secs, t, { country = 'TH', ground = 'rail', labels = ['Zug kommt in', 'Zug fährt ein!'] } = {}) {
  const { x, y, r, base } = clockPos(W, ground);
  const col = CLOCK_COLORS[country] || CLOCK_COLORS.TH;
  ctx.beginPath(); rr(ctx, x - 5, y + r - 4, 10, base - (y + r) + 6, 2); fs(ctx, col, 2);
  ctx.beginPath(); rr(ctx, x - 12, base - 6, 24, 8, 2); fs(ctx, shade(col, -0.2), 1.8);
  ctx.beginPath(); circle(ctx, x, y, r + 8); fs(ctx, col, 3);
  ctx.beginPath(); circle(ctx, x, y, r); fs(ctx, '#fffaf0', 2);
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
  const a = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8));
  ctx.strokeStyle = '#d9483b'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); circle(ctx, x, y, 4); fs(ctx, '#d9483b', 1.4);
  const pulse = secs <= 5 && secs > 0 ? 1 + Math.max(0, Math.sin(t * Math.PI * 2)) * 0.12 : 1;
  ctx.save();
  ctx.translate(x, y + 2);
  ctx.scale(pulse, pulse);
  outlinedText(ctx, secs > 0 ? String(secs) : '0', 0, 12, { size: secs > 0 ? 38 : 30, color: secs <= 5 ? '#d9483b' : '#2b2230', stroke: '#fffaf0', lw: 5, weight: 900 });
  ctx.restore();
  outlinedText(ctx, secs > 0 ? labels[0] : labels[1], x, y - r - 18, { size: 18, color: '#ffffff', lw: 5, weight: 800 });
}
