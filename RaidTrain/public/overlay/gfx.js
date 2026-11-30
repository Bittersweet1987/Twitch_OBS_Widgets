// Zeichen-Hilfsfunktionen im einheitlichen Comic-Stil (dunkle, warme Konturen + Zellschattierung).
export const OUTLINE = '#2b2230';

export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
const cache = new Map();
/** amt > 0 hellt auf, amt < 0 dunkelt ab. */
export function shade(hex, amt) {
  const key = hex + amt;
  let v = cache.get(key);
  if (v) return v;
  const [r, g, b] = hexToRgb(hex);
  v = amt >= 0
    ? rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt)
    : rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
  if (cache.size > 2000) cache.clear();
  cache.set(key, v);
  return v;
}
export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Stil-Schalter. soft = weich schattierter 3D-Cartoon-Look (Volumen durch Innenschatten und
 * Glanzkante, nur zarte Konturen). Wird beim Rendern der Sprites verwendet.
 */
export const STYLE = { soft: false };
const SOFT_LINE = 'rgba(45,28,36,0.38)';

/** Weiche Volumenschattierung für den aktuellen Pfad (Pfad muss noch gesetzt sein). */
function softShade(ctx, fill, depth = 1) {
  const sc = Math.abs(ctx.getTransform().a) || 1;
  const u = sc * depth;
  ctx.save();
  ctx.clip();
  ctx.rect(-1e5, -1e5, 2e5, 2e5);
  // Umgebungsverdunklung am Rand (Rundung)
  ctx.shadowColor = rgba(shade(fill, -0.55), 0.38);
  ctx.shadowBlur = 7 * u;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#000';
  ctx.fill('evenodd');
  // Eigenschatten unten rechts
  ctx.shadowColor = rgba(shade(fill, -0.45), 0.45);
  ctx.shadowBlur = 9 * u;
  ctx.shadowOffsetX = -4 * u;
  ctx.shadowOffsetY = -5 * u;
  ctx.fill('evenodd');
  // Glanzkante oben links
  ctx.shadowColor = 'rgba(255,255,255,0.55)';
  ctx.shadowBlur = 6 * u;
  ctx.shadowOffsetX = 2.5 * u;
  ctx.shadowOffsetY = 3 * u;
  ctx.fill('evenodd');
  ctx.restore();
}

/** Füllt den aktuellen Pfad und zieht die Kontur (im Soft-Stil: Volumen + zarte Linie). */
export function fs(ctx, fill, lw = 2.4, stroke = OUTLINE) {
  if (STYLE.soft) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw > 0) {
      ctx.lineWidth = Math.max(0.8, lw * 0.45);
      ctx.strokeStyle = stroke === OUTLINE ? SOFT_LINE : stroke;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    if (fill && typeof fill === 'string' && fill[0] === '#' && lw > 1.2) softShade(ctx, fill, Math.min(1, lw / 2.4));
    return;
  }
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/** Füllt den Pfad mit Schattierung (Comic: Zellschatten, Soft: Volumen). */
export function cel(ctx, fill, { lw = 2.4, shadeX = 0.25, bounds = [-60, -200, 120, 260], dark = -0.16, light = 0 } = {}) {
  if (STYLE.soft) { fs(ctx, fill, Math.max(lw, 2.4)); return; }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const [bx, by, bw, bh] = bounds;
  ctx.fillStyle = shade(fill, dark);
  ctx.fillRect(shadeX, by, bw, bh);
  if (light) {
    ctx.fillStyle = shade(fill, light);
    ctx.fillRect(bx, by, bw * 0.12, bh);
  }
  ctx.restore();
  if (lw > 0) fs(ctx, null, lw);
}

export function circle(ctx, x, y, r) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, Math.PI * 2);
}
export function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

/** Dicke Linie mit Kontur (für Arme/Beine/Stangen). */
export function limb(ctx, x1, y1, x2, y2, w, color, lw = 2.4) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = STYLE.soft ? SOFT_LINE : OUTLINE;
  ctx.lineWidth = w + (STYLE.soft ? lw * 0.7 : lw * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
  if (STYLE.soft && w > 3) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = w * 0.3;
    ctx.beginPath(); ctx.moveTo(x1 - w * 0.18, y1 - w * 0.1); ctx.lineTo(x2 - w * 0.18, y2 - w * 0.1); ctx.stroke();
  }
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export const THAI_FONT = "'Leelawadee UI','Leelawadee','Tahoma','Noto Sans Thai',sans-serif";
export const UI_FONT = "'Segoe UI','Trebuchet MS','Leelawadee UI',Tahoma,sans-serif";

/** Text mit dunkler Kontur (für Namen und Banner). */
export function outlinedText(ctx, text, x, y, { size = 20, color = '#fff', stroke = OUTLINE, lw = 4, weight = 800, font = UI_FONT, align = 'center', baseline = 'alphabetic' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; }
export function easeOut(t) { return 1 - (1 - t) ** 3; }
export function easeIn(t) { return t * t * t; }
export function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
export function lerp(a, b, t) { return a + (b - a) * t; }
