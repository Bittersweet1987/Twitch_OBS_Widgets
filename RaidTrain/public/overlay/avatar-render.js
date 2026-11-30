// Darstellung der Comic-Figuren. Kopf, Rumpf und Kleidung werden einmalig in ein Sprite gerendert
// (Vorder- und Rückansicht); Arme, Beine und Handgegenstände werden live gezeichnet, damit die
// Figuren laufen, winken und Gepäck tragen können. Koordinaten: Füße bei (0,0), Höhe ≈ 100 Einheiten.
import { SKIN, normalizeSpec } from '../shared/avatar-catalog.js';
import { OUTLINE, shade, rgba, rr, fs, cel, circle, ellipse, limb, makeCanvas } from './gfx.js';

const LW = 2.4;
const BODY = {
  slim: { torsoW: 25, torsoH: 30, legLen: 26, headR: 21, belly: 0, legW: 7.2 },
  regular: { torsoW: 30, torsoH: 30, legLen: 24, headR: 22, belly: 0, legW: 8 },
  round: { torsoW: 38, torsoH: 31, legLen: 20, headR: 22, belly: 6, legW: 9.5 },
  tall: { torsoW: 28, torsoH: 34, legLen: 31, headR: 21, belly: 0, legW: 7.8 },
  kid: { torsoW: 25, torsoH: 22, legLen: 16, headR: 21, belly: 1, legW: 7.2 },
  stocky: { torsoW: 36, torsoH: 29, legLen: 21, headR: 23, belly: 2, legW: 9.5 },
};

const SLEEVES = { tshirt: 0.42, hawaiian: 0.45, tank: 0, hoodie: 1, polo: 0.42, dress: 0, stripes: 1, jacket: 1, shirt: 0.72, sweater: 1, overalls: 0.42, jersey: 0.45 };
const PANTS = { shorts: 0.45, jeans: 1, elephant: 1, skirt: 0, pants: 1, muaythai: 0.5 };

const SPR_BOTTOM = 6;
export const CHIBI_HEAD = 1.95;

/**
 * Körpermaße. chibi = stark überzeichnet (riesiger Kopf, Mini-Körper) – Standard für das Overlay.
 * Bei chibi wird der Kopf mit den normalen Maßen gezeichnet und per Transformation vergrößert.
 */
export function metrics(spec, chibi = false) {
  const b = BODY[spec.body] || BODY.regular;
  if (!chibi) {
    const hipY = -b.legLen;
    const shoulderY = hipY - b.torsoH;
    const headCY = shoulderY - b.headR * 0.8;
    return { ...b, hipY, shoulderY, headCY, top: headCY - b.headR, armLen: b.torsoH * 0.62 + 8, headF: 1 };
  }
  const base = metrics(spec, false);
  const torsoW = b.torsoW * 0.85 + 2;
  const torsoH = b.torsoH * 0.6 + 2;
  const legLen = b.legLen * 0.48 + 3;
  const hipY = -legLen;
  const shoulderY = hipY - torsoH;
  const headCY = shoulderY - b.headR * CHIBI_HEAD * 0.7;
  return {
    ...b, torsoW, torsoH, legLen, legW: b.legW * 0.9, hipY, shoulderY, headCY,
    top: headCY - b.headR * CHIBI_HEAD, armLen: torsoH * 0.6 + 7, headF: CHIBI_HEAD, base,
  };
}

/** Erzeugt die Sprites (vorne/hinten) einer Figur in der gewünschten Auflösung. */
export function buildAvatar(rawSpec, unitPx = 2, { chibi = false, back = true } = {}) {
  const spec = normalizeSpec(rawSpec);
  const m = metrics(spec, chibi);
  const sprW = chibi ? 210 : 130;
  const sprTop = chibi ? -215 : -165;
  const make = (view) => {
    const c = makeCanvas(sprW * unitPx, (SPR_BOTTOM - sprTop) * unitPx);
    const ctx = c.getContext('2d');
    ctx.scale(unitPx, unitPx);
    ctx.translate(sprW / 2, -sprTop);
    drawUpper(ctx, spec, m, view);
    return c;
  };
  return {
    spec, m, unitPx, chibi,
    front: make('front'),
    back: back ? make('back') : null,
    ox: sprW / 2,
    oy: -sprTop,
    sprTop,
    skin: SKIN[spec.skin] || SKIN[1],
  };
}

export function releaseAvatar(av) {
  if (!av) return;
  av.front.width = av.front.height = 0;
  if (av.back) av.back.width = av.back.height = 0;
}

// ---------------------------------------------------------------------------------------------
// Oberkörper-Sprite
// ---------------------------------------------------------------------------------------------
function drawUpper(ctx, s, m, view) {
  const skin = SKIN[s.skin] || SKIN[1];
  const back = view === 'back';
  // Kopfteile werden mit Normalmaßen gezeichnet und bei Chibi-Figuren vergrößert.
  const head = (fn) => {
    if (m.headF === 1) { fn(m); return; }
    ctx.save();
    ctx.translate(0, m.headCY);
    ctx.scale(m.headF, m.headF);
    ctx.translate(0, -m.base.headCY);
    fn(m.base);
    ctx.restore();
  };

  if (!back) drawBackAccessoryBehind(ctx, s, m);
  if (!back && s.top === 'hoodie') drawHoodBehind(ctx, s, m);
  if (!back) head((mh) => drawHairBack(ctx, s, mh));

  drawPelvis(ctx, s, m);
  drawTorso(ctx, s, m, skin, back);
  if (s.bottom === 'skirt') drawSkirt(ctx, s, m);
  if (s.scarf) drawScarf(ctx, s, m, back);
  if (!back) drawFrontStraps(ctx, s, m);

  head((mh) => {
    drawHead(ctx, s, mh, skin, back);
    if (back) {
      drawHairBackView(ctx, s, mh);
    } else {
      drawFace(ctx, s, mh);
      drawHairFront(ctx, s, mh);
    }
    drawHeadwear(ctx, s, mh, back);
    if (!back) drawGlasses(ctx, s, mh);
  });
  if (back) drawBackAccessoryOnBack(ctx, s, m);
}

function torsoPath(ctx, m, inset = 0) {
  const w = m.torsoW - inset * 2;
  const y0 = m.shoulderY + inset;
  const y1 = m.hipY + 3 - inset;
  const b = m.belly;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, y0 + 1);
  ctx.quadraticCurveTo(0, y0 - 3, w * 0.42, y0 + 1);
  ctx.quadraticCurveTo(w * 0.56 + b, y0 + (y1 - y0) * 0.55, w * 0.5, y1);
  ctx.quadraticCurveTo(0, y1 + 2, -w * 0.5, y1);
  ctx.quadraticCurveTo(-w * 0.56 - b, y0 + (y1 - y0) * 0.55, -w * 0.42, y0 + 1);
  ctx.closePath();
}

function drawPelvis(ctx, s, m) {
  if (s.bottom === 'skirt') return;
  const col = s.top === 'overalls' ? s.bottomColor : s.bottomColor;
  const w = m.torsoW * (s.bottom === 'elephant' || s.bottom === 'muaythai' ? 1.02 : 0.94) + m.belly;
  ctx.beginPath();
  rr(ctx, -w / 2, m.hipY - 6, w, 13, 5);
  cel(ctx, col, { shadeX: w * 0.18 });
  if (s.bottom === 'muaythai') {
    // breiter Bund mit Thai-Schriftzug
    ctx.beginPath();
    rr(ctx, -w / 2, m.hipY - 7, w, 6, 2.5);
    fs(ctx, '#f4f1e6', 1.6);
    ctx.fillStyle = s.bottomColor;
    ctx.font = 'bold 4.3px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('มวยไทย', 0, m.hipY - 2.4);
  }
}

function drawTorso(ctx, s, m, skin, back) {
  const col = s.topColor;
  const y0 = m.shoulderY;
  const y1 = m.hipY + 3;
  const w = m.torsoW;
  torsoPath(ctx, m);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Muster
  switch (s.top) {
    case 'hawaiian': {
      const fc = shade(col, 0.55);
      for (let yy = y0 + 4; yy < y1; yy += 9) {
        for (let xx = -w / 2 + ((yy / 9) % 2 ? 2 : 6); xx < w / 2 + 4; xx += 10) {
          ctx.fillStyle = fc;
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(xx + Math.cos(a) * 1.9, yy + Math.sin(a) * 1.9, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffd34d';
          ctx.beginPath();
          ctx.arc(xx, yy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'stripes':
      ctx.fillStyle = s.topColor === '#fafaf6' ? '#3f6fc4' : '#fafaf6';
      for (let yy = y0 + 4; yy < y1; yy += 6) ctx.fillRect(-w, yy, w * 2, 2.6);
      break;
    case 'sweater': {
      ctx.fillStyle = shade(col, 0.4);
      ctx.fillRect(-w, y0 + 8, w * 2, 5);
      ctx.strokeStyle = shade(col, -0.3);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let xx = -w / 2 - 2; xx < w / 2 + 2; xx += 4) {
        ctx.moveTo(xx, y0 + 12);
        ctx.lineTo(xx + 2, y0 + 9);
        ctx.lineTo(xx + 4, y0 + 12);
      }
      ctx.stroke();
      break;
    }
    case 'jersey':
      ctx.fillStyle = '#fafaf6';
      ctx.fillRect(-w / 2 - 2, y0, 3.5, y1 - y0);
      ctx.fillRect(w / 2 - 1.5, y0, 3.5, y1 - y0);
      break;
    case 'overalls':
      break;
    default:
      break;
  }
  // Zellschatten
  ctx.fillStyle = 'rgba(40,20,40,0.16)';
  ctx.fillRect(w * 0.2, y0 - 5, w, y1 - y0 + 10);
  ctx.restore();
  torsoPath(ctx, m);
  fs(ctx, null, LW);

  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;
  const nk = m.headR * 0.3;
  if (back) {
    if (s.top === 'jersey') {
      ctx.fillStyle = '#fafaf6';
      ctx.font = `900 ${m.torsoH * 0.5}px 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(7 + (s.topColor.charCodeAt(2) % 23)), 0, y0 + m.torsoH * 0.65);
    }
    if (s.top === 'overalls') {
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, y0 + 1); ctx.lineTo(w * 0.15, y1 - 6);
      ctx.moveTo(w * 0.3, y0 + 1); ctx.lineTo(-w * 0.15, y1 - 6);
      ctx.strokeStyle = s.bottomColor; ctx.lineWidth = 4; ctx.stroke();
    }
    return;
  }
  // Ausschnitt / Details vorne
  switch (s.top) {
    case 'tank':
    case 'dress':
      ctx.beginPath();
      ctx.moveTo(-nk * 1.6, y0 + 0.5);
      ctx.quadraticCurveTo(0, y0 + 10, nk * 1.6, y0 + 0.5);
      ctx.closePath();
      fs(ctx, skin, 1.6);
      if (s.top === 'dress') {
        ctx.beginPath();
        rr(ctx, -w * 0.5, y1 - 7, w, 3, 1.5);
        fs(ctx, shade(col, -0.25), 0);
      }
      break;
    case 'hawaiian':
    case 'polo':
    case 'shirt': {
      const cc = s.top === 'hawaiian' ? shade(col, 0.3) : s.top === 'polo' ? shade(col, -0.15) : '#fafaf6';
      ctx.beginPath();
      ctx.moveTo(-nk * 1.2, y0);
      ctx.lineTo(0, y0 + 7);
      ctx.lineTo(nk * 1.2, y0);
      ctx.closePath();
      fs(ctx, skin, 1.2);
      ctx.beginPath();
      ctx.moveTo(-nk * 1.5, y0 - 0.5); ctx.lineTo(-1, y0 + 7); ctx.lineTo(-nk * 1.9, y0 + 5); ctx.closePath();
      ctx.moveTo(nk * 1.5, y0 - 0.5); ctx.lineTo(1, y0 + 7); ctx.lineTo(nk * 1.9, y0 + 5); ctx.closePath();
      fs(ctx, cc, 1.3);
      ctx.fillStyle = OUTLINE;
      for (let yy = y0 + 11; yy < y1 - 3; yy += 6) { ctx.beginPath(); circle(ctx, 0, yy, 0.9); ctx.fill(); }
      if (s.top === 'shirt') {
        ctx.beginPath(); rr(ctx, w * 0.1, y0 + 9, w * 0.22, 6, 1); fs(ctx, null, 1.1);
      }
      break;
    }
    case 'hoodie':
      ctx.beginPath();
      rr(ctx, -w * 0.3, y1 - m.torsoH * 0.42, w * 0.6, m.torsoH * 0.32, 4);
      fs(ctx, shade(col, -0.12), 1.4);
      ctx.beginPath();
      ctx.moveTo(-3, y0 + 2); ctx.lineTo(-3.5, y0 + 11);
      ctx.moveTo(3, y0 + 2); ctx.lineTo(3.5, y0 + 11);
      ctx.strokeStyle = '#fafaf6'; ctx.lineWidth = 1.4; ctx.stroke();
      break;
    case 'jacket':
      ctx.beginPath();
      ctx.moveTo(-w * 0.18, y0 + 0.5);
      ctx.lineTo(w * 0.18, y0 + 0.5);
      ctx.lineTo(w * 0.14, y1 - 1);
      ctx.lineTo(-w * 0.14, y1 - 1);
      ctx.closePath();
      fs(ctx, s.topColor === '#fafaf6' ? '#3f4148' : '#fafaf6', 1.4);
      ctx.beginPath();
      ctx.moveTo(-w * 0.18, y0 + 0.5); ctx.lineTo(-w * 0.05, y0 + 10); ctx.lineTo(-w * 0.2, y0 + 12);
      ctx.moveTo(w * 0.18, y0 + 0.5); ctx.lineTo(w * 0.05, y0 + 10); ctx.lineTo(w * 0.2, y0 + 12);
      ctx.lineWidth = 1.4; ctx.strokeStyle = OUTLINE; ctx.stroke();
      break;
    case 'jersey':
      ctx.beginPath();
      ctx.moveTo(-nk * 1.2, y0); ctx.lineTo(0, y0 + 6); ctx.lineTo(nk * 1.2, y0);
      ctx.strokeStyle = '#fafaf6'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = '#fafaf6';
      ctx.font = `900 ${m.torsoH * 0.36}px 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(7 + (s.topColor.charCodeAt(2) % 23)), w * 0.18, y0 + m.torsoH * 0.62);
      break;
    case 'overalls': {
      const bc = s.bottomColor;
      ctx.beginPath();
      rr(ctx, -w * 0.32, y0 + m.torsoH * 0.38, w * 0.64, m.torsoH * 0.66, 3);
      cel(ctx, bc, { shadeX: w * 0.12, lw: 1.6 });
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, y0 + m.torsoH * 0.4); ctx.lineTo(-w * 0.34, y0 + 1);
      ctx.moveTo(w * 0.28, y0 + m.torsoH * 0.4); ctx.lineTo(w * 0.34, y0 + 1);
      ctx.strokeStyle = bc; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); circle(ctx, -w * 0.24, y0 + m.torsoH * 0.46, 1.5); circle(ctx, w * 0.24, y0 + m.torsoH * 0.46, 1.5); ctx.fill();
      ctx.beginPath(); rr(ctx, -w * 0.12, y0 + m.torsoH * 0.55, w * 0.24, 6, 1); fs(ctx, shade(bc, -0.15), 1.1);
      break;
    }
    default: // tshirt, stripes, sweater
      ctx.beginPath();
      ctx.arc(0, y0 - 1, nk * 1.15, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = shade(col, -0.3);
      ctx.lineWidth = 2;
      ctx.stroke();
  }
}

function drawSkirt(ctx, s, m) {
  const col = s.bottomColor;
  const wTop = m.torsoW * 0.92 + m.belly;
  const wBot = m.torsoW * 1.38 + m.belly;
  const y0 = m.hipY - 5;
  const y1 = m.hipY + (s.top === 'dress' ? 14 : 11);
  ctx.beginPath();
  ctx.moveTo(-wTop / 2, y0);
  ctx.lineTo(wTop / 2, y0);
  ctx.lineTo(wBot / 2, y1);
  ctx.quadraticCurveTo(0, y1 + 3, -wBot / 2, y1);
  ctx.closePath();
  cel(ctx, col, { shadeX: wTop * 0.15 });
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i * wTop * 0.18, y0 + 3);
    ctx.lineTo(i * wBot * 0.2, y1 - 1);
  }
  ctx.strokeStyle = shade(col, -0.25);
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawScarf(ctx, s, m, back) {
  const y = m.shoulderY;
  ctx.beginPath();
  ctx.ellipse(0, y + 1, m.headR * 0.62, 4.2, 0, 0, Math.PI * 2);
  fs(ctx, s.scarf, 1.6);
  if (!back) {
    ctx.beginPath();
    ctx.moveTo(-2, y + 3); ctx.lineTo(-7, y + 14); ctx.lineTo(1, y + 12); ctx.closePath();
    ctx.moveTo(2, y + 3); ctx.lineTo(8, y + 13); ctx.lineTo(3, y + 13); ctx.closePath();
    fs(ctx, shade(s.scarf, -0.12), 1.4);
  }
}

function drawHoodBehind(ctx, s, m) {
  ctx.beginPath();
  ctx.ellipse(0, m.shoulderY - 2, m.headR * 0.95, 8, 0, 0, Math.PI * 2);
  fs(ctx, shade(s.topColor, -0.12), LW);
}

function drawFrontStraps(ctx, s, m) {
  const y0 = m.shoulderY;
  const w = m.torsoW;
  if (s.accessory === 'backpack') {
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, y0 + 1); ctx.quadraticCurveTo(-w * 0.36, y0 + m.torsoH * 0.5, -w * 0.28, m.hipY - 2);
    ctx.moveTo(w * 0.3, y0 + 1); ctx.quadraticCurveTo(w * 0.36, y0 + m.torsoH * 0.5, w * 0.28, m.hipY - 2);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5.4; ctx.stroke();
    ctx.strokeStyle = shade(s.accColor, -0.1); ctx.lineWidth = 3; ctx.stroke();
  } else if (s.accessory === 'guitar' || s.accessory === 'duffel' || s.accessory === 'camera') {
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, y0 + 1);
    ctx.lineTo(w * 0.45, m.hipY - 1);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.strokeStyle = s.accessory === 'guitar' ? '#3a2a22' : shade(s.accColor, -0.2); ctx.lineWidth = 2.2; ctx.stroke();
  }
  if (s.accessory === 'duffel') {
    // Tasche an der Hüfte
    ctx.beginPath();
    rr(ctx, m.torsoW * 0.32, m.hipY - 10, 18, 12, 5);
    cel(ctx, s.accColor, { shadeX: m.torsoW * 0.32 + 10 });
    ctx.beginPath(); ctx.moveTo(m.torsoW * 0.32 + 3, m.hipY - 4); ctx.lineTo(m.torsoW * 0.32 + 15, m.hipY - 4);
    ctx.strokeStyle = shade(s.accColor, -0.35); ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function drawBackAccessoryBehind(ctx, s, m) {
  if (s.accessory === 'backpack') {
    const w = m.torsoW + 10;
    ctx.beginPath();
    rr(ctx, -w / 2, m.shoulderY + 2, w, m.torsoH - 2, 7);
    fs(ctx, shade(s.accColor, -0.2), LW);
    // Isomatte oben drauf (Backpacker-Detail)
    ctx.beginPath();
    rr(ctx, -w / 2 - 2, m.shoulderY - 3, w + 4, 7, 3.5);
    fs(ctx, '#7aa35a', 1.8);
  } else if (s.accessory === 'guitar') {
    ctx.save();
    ctx.translate(-m.torsoW * 0.15, m.shoulderY + 6);
    ctx.rotate(-0.55);
    ctx.beginPath(); rr(ctx, -2.5, -46, 5, 40, 1.5); fs(ctx, '#5a3b26', 1.8);
    ctx.beginPath(); rr(ctx, -4, -54, 8, 10, 2); fs(ctx, '#3a2a22', 1.8);
    ctx.restore();
  }
}

function drawBackAccessoryOnBack(ctx, s, m) {
  if (s.accessory === 'backpack') {
    const w = m.torsoW * 0.86;
    ctx.beginPath();
    rr(ctx, -w / 2, m.shoulderY + 1, w, m.torsoH + 2, 7);
    cel(ctx, s.accColor, { shadeX: w * 0.15 });
    ctx.beginPath();
    rr(ctx, -w * 0.32, m.shoulderY + m.torsoH * 0.45, w * 0.64, m.torsoH * 0.42, 4);
    fs(ctx, shade(s.accColor, -0.15), 1.6);
    ctx.beginPath();
    rr(ctx, -w / 2 - 3, m.shoulderY - 4, w + 6, 7, 3.5);
    fs(ctx, '#7aa35a', 1.8);
  } else if (s.accessory === 'guitar') {
    ctx.save();
    ctx.translate(0, m.shoulderY + m.torsoH * 0.5);
    ctx.rotate(0.55);
    ctx.beginPath(); rr(ctx, -2.5, -44, 5, 36, 1.5); fs(ctx, '#5a3b26', 1.8);
    ctx.beginPath(); rr(ctx, -4, -52, 8, 10, 2); fs(ctx, '#3a2a22', 1.8);
    ctx.beginPath(); ellipse(ctx, 0, 2, 13, 15); ellipse(ctx, 0, -12, 10, 10); fs(ctx, s.accColor, 0);
    ctx.beginPath(); ctx.ellipse(0, 2, 13, 15, 0, 0, Math.PI * 2); fs(ctx, s.accColor, 2);
    ctx.beginPath(); ctx.ellipse(0, -12, 10, 10, 0, 0, Math.PI * 2); fs(ctx, s.accColor, 2);
    ctx.restore();
  } else if (s.accessory === 'duffel') {
    ctx.beginPath();
    rr(ctx, -m.torsoW * 0.32 - 18, m.hipY - 10, 18, 12, 5);
    cel(ctx, s.accColor, { shadeX: -m.torsoW * 0.32 - 8 });
  }
}

// ---------------------------------------------------------------------------------------------
// Kopf und Gesicht
// ---------------------------------------------------------------------------------------------
function drawHead(ctx, s, m, skin, back) {
  const R = m.headR;
  const c = m.headCY;
  // Ohren
  ctx.beginPath();
  circle(ctx, -R * 0.98, c + 2, R * 0.22);
  circle(ctx, R * 0.98, c + 2, R * 0.22);
  fs(ctx, shade(skin, -0.05), LW);
  // Kopf
  ctx.beginPath();
  ctx.ellipse(0, c, R * 1.03, R, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade(skin, -0.12);
  ctx.beginPath();
  ctx.ellipse(R * 0.55, c + R * 0.25, R * 0.75, R * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, c, R * 1.03, R, 0, 0, Math.PI * 2);
  fs(ctx, null, LW);
  if (back) {
    // Nacken-Andeutung
    ctx.beginPath();
    ctx.moveTo(-R * 0.25, c + R * 0.92);
    ctx.quadraticCurveTo(0, c + R * 0.8, R * 0.25, c + R * 0.92);
    ctx.strokeStyle = shade(skin, -0.3); ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function drawFace(ctx, s, m) {
  const R = m.headR;
  const c = m.headCY;
  const ey = c + R * 0.14;
  const ex = R * 0.37;
  const my = c + R * 0.52;

  // Wangen
  if (s.cheeks) {
    ctx.fillStyle = 'rgba(240,110,120,0.38)';
    ctx.beginPath();
    ellipse(ctx, -R * 0.6, c + R * 0.42, 4.2, 2.6);
    ellipse(ctx, R * 0.6, c + R * 0.42, 4.2, 2.6);
    ctx.fill();
  }
  // Bart (unter dem Mund)
  if (s.facial === 'beard') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.95, c + R * 0.05);
    ctx.quadraticCurveTo(-R * 0.9, c + R * 1.25, 0, c + R * 1.28);
    ctx.quadraticCurveTo(R * 0.9, c + R * 1.25, R * 0.95, c + R * 0.05);
    ctx.quadraticCurveTo(R * 0.6, c + R * 0.62, 0, c + R * 0.4);
    ctx.quadraticCurveTo(-R * 0.6, c + R * 0.62, -R * 0.95, c + R * 0.05);
    ctx.closePath();
    cel(ctx, s.hairColor, { lw: 2, shadeX: R * 0.4 });
  } else if (s.facial === 'stubble') {
    ctx.fillStyle = rgba('#3a2a2a', 0.18);
    ctx.beginPath();
    ctx.ellipse(0, c + R * 0.62, R * 0.72, R * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (s.facial === 'goatee') {
    ctx.beginPath();
    ctx.moveTo(-R * 0.22, c + R * 0.7);
    ctx.lineTo(R * 0.22, c + R * 0.7);
    ctx.lineTo(0, c + R * 1.06);
    ctx.closePath();
    fs(ctx, s.hairColor, 1.6);
  }

  // Augen
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const dotEye = (x) => {
    ctx.beginPath(); ellipse(ctx, x, ey, 2.7, 3.4); ctx.fillStyle = OUTLINE; ctx.fill();
    ctx.beginPath(); circle(ctx, x + 0.9, ey - 1.2, 0.95); ctx.fillStyle = '#fff'; ctx.fill();
  };
  const arcEye = (x) => {
    ctx.beginPath(); ctx.arc(x, ey + 1.5, 3.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
  };
  const bigEye = (x, star) => {
    ctx.beginPath(); ellipse(ctx, x, ey, 4.4, 5); fs(ctx, '#fff', 1.6);
    ctx.beginPath(); ellipse(ctx, x + 0.4, ey + 0.6, 2.9, 3.5); ctx.fillStyle = star ? '#6b3fa0' : OUTLINE; ctx.fill();
    ctx.fillStyle = '#fff';
    if (star) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 ? 0.7 : 1.9;
        ctx.lineTo(x + 0.4 + Math.cos(a) * rad, ey + 0.2 + Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); circle(ctx, x + 1.5, ey - 1.3, 1.25); circle(ctx, x - 0.8, ey + 1.6, 0.6); ctx.fill();
    }
  };
  const sleepyEye = (x) => {
    ctx.beginPath(); ctx.arc(x, ey - 0.5, 3.2, Math.PI * 0.1, Math.PI * 0.9);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 3.4, ey + 0.3); ctx.lineTo(x + 3.4, ey + 0.3); ctx.lineWidth = 1.6; ctx.stroke();
  };
  switch (s.eyes) {
    case 'happy': arcEye(-ex); arcEye(ex); break;
    case 'big': bigEye(-ex); bigEye(ex); break;
    case 'star': bigEye(-ex, true); bigEye(ex, true); break;
    case 'sleepy': sleepyEye(-ex); sleepyEye(ex); break;
    case 'wink': dotEye(-ex); arcEye(ex); break;
    default: dotEye(-ex); dotEye(ex);
  }
  // Augenbrauen (dezent, geben Ausdruck)
  if (s.eyes !== 'sleepy') {
    ctx.beginPath();
    const by = ey - (s.eyes === 'big' || s.eyes === 'star' ? 7.6 : 6.2);
    ctx.moveTo(-ex - 3, by + 0.6); ctx.quadraticCurveTo(-ex, by - 1.2, -ex + 3, by + 0.2);
    ctx.moveTo(ex - 3, by + 0.2); ctx.quadraticCurveTo(ex, by - 1.2, ex + 3, by + 0.6);
    ctx.strokeStyle = shade(s.hairColor === '#f4f2ed' || s.hairColor === '#f1e8cf' ? '#8a7f70' : s.hairColor, -0.25);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Nase
  ctx.beginPath();
  ctx.arc(0.5, c + R * 0.32, 1.6, Math.PI * 0.1, Math.PI * 0.85);
  ctx.strokeStyle = rgba(OUTLINE, 0.55);
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Schnurrbart (über dem Mund)
  if (s.facial === 'moustache') {
    ctx.beginPath();
    ctx.moveTo(0, c + R * 0.42);
    ctx.quadraticCurveTo(-R * 0.25, c + R * 0.32, -R * 0.42, c + R * 0.5);
    ctx.quadraticCurveTo(-R * 0.2, c + R * 0.56, 0, c + R * 0.47);
    ctx.quadraticCurveTo(R * 0.2, c + R * 0.56, R * 0.42, c + R * 0.5);
    ctx.quadraticCurveTo(R * 0.25, c + R * 0.32, 0, c + R * 0.42);
    fs(ctx, s.hairColor, 1.4);
  }

  // Mund
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  const mouthDark = '#7a2a35';
  switch (s.mouth) {
    case 'grin':
      ctx.beginPath();
      ctx.moveTo(-5, my - 1);
      ctx.quadraticCurveTo(0, my - 0.5, 5, my - 1);
      ctx.quadraticCurveTo(4.5, my + 6, 0, my + 6);
      ctx.quadraticCurveTo(-4.5, my + 6, -5, my - 1);
      fs(ctx, mouthDark, 1.6);
      ctx.beginPath(); rr(ctx, -3.8, my - 0.6, 7.6, 2.2, 1); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, my + 4.4, 2.5, 1.3, 0, 0, Math.PI * 2); ctx.fillStyle = '#e8707e'; ctx.fill();
      break;
    case 'open':
      ctx.beginPath(); ctx.ellipse(0, my + 1.5, 3.4, 4, 0, 0, Math.PI * 2); fs(ctx, mouthDark, 1.6);
      ctx.beginPath(); ctx.ellipse(0, my + 3.6, 2.2, 1.4, 0, 0, Math.PI * 2); ctx.fillStyle = '#e8707e'; ctx.fill();
      break;
    case 'tongue':
      ctx.beginPath(); ctx.arc(0, my - 1.5, 4.6, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1.6, my + 2.4); ctx.quadraticCurveTo(-2, my + 6.5, 0.6, my + 6.2); ctx.quadraticCurveTo(2.8, my + 6, 2.2, my + 2.2);
      fs(ctx, '#e8707e', 1.4);
      break;
    case 'smirk':
      ctx.beginPath(); ctx.moveTo(-4, my + 1.2); ctx.quadraticCurveTo(1, my + 3, 4.6, my - 1); ctx.stroke();
      break;
    case 'o':
      ctx.beginPath(); ctx.ellipse(0, my + 1.4, 2, 2.4, 0, 0, Math.PI * 2); fs(ctx, mouthDark, 1.5);
      break;
    case 'cat':
      ctx.beginPath();
      ctx.moveTo(-4.6, my); ctx.quadraticCurveTo(-2.3, my + 3.4, 0, my + 0.2);
      ctx.quadraticCurveTo(2.3, my + 3.4, 4.6, my);
      ctx.stroke();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, my - 2, 4.4, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// Haare
// ---------------------------------------------------------------------------------------------
function drawHairBack(ctx, s, m) {
  const R = m.headR;
  const c = m.headCY;
  const col = s.hairColor;
  ctx.beginPath();
  switch (s.hair) {
    case 'bob':
      ctx.moveTo(-R * 1.18, c - R * 0.2);
      ctx.quadraticCurveTo(-R * 1.3, c + R * 0.9, -R * 0.9, c + R * 0.95);
      ctx.lineTo(R * 0.9, c + R * 0.95);
      ctx.quadraticCurveTo(R * 1.3, c + R * 0.9, R * 1.18, c - R * 0.2);
      ctx.closePath();
      break;
    case 'long':
      ctx.moveTo(-R * 1.12, c - R * 0.3);
      ctx.quadraticCurveTo(-R * 1.35, c + R * 1.2, -R * 1.05, c + R * 2.05);
      ctx.quadraticCurveTo(0, c + R * 2.25, R * 1.05, c + R * 2.05);
      ctx.quadraticCurveTo(R * 1.35, c + R * 1.2, R * 1.12, c - R * 0.3);
      ctx.closePath();
      break;
    case 'wavy':
      ctx.moveTo(-R * 1.12, c - R * 0.3);
      for (let i = 0; i <= 4; i++) ctx.quadraticCurveTo(-R * (1.4 - (i % 2) * 0.25), c + R * (0.2 + i * 0.35), -R * (1.15 - (i % 2) * 0.1), c + R * (0.38 + i * 0.35));
      ctx.quadraticCurveTo(0, c + R * 2.05, R * 1.1, c + R * 1.75);
      for (let i = 4; i >= 0; i--) ctx.quadraticCurveTo(R * (1.4 - (i % 2) * 0.25), c + R * (0.2 + i * 0.35), R * (1.15 - (i % 2) * 0.1), c + R * (0.02 + i * 0.35));
      ctx.closePath();
      break;
    case 'afro':
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        circle(ctx, Math.cos(a) * R * 1.12, c - R * 0.15 + Math.sin(a) * R * 1.05, R * 0.42);
      }
      ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, c - R * 0.15, R * 1.45, R * 1.35, 0, 0, Math.PI * 2);
      break;
    case 'pigtails':
      ctx.ellipse(-R * 1.25, c + R * 0.35, R * 0.38, R * 0.62, 0.35, 0, Math.PI * 2);
      ctx.moveTo(R * 1.25 + R * 0.38, c + R * 0.35);
      ctx.ellipse(R * 1.25, c + R * 0.35, R * 0.38, R * 0.62, -0.35, 0, Math.PI * 2);
      break;
    case 'ponytail':
      ctx.moveTo(R * 0.7, c - R * 0.55);
      ctx.quadraticCurveTo(R * 1.75, c - R * 0.4, R * 1.4, c + R * 1.1);
      ctx.quadraticCurveTo(R * 1.15, c + R * 0.3, R * 0.8, c);
      ctx.closePath();
      break;
    default:
      return;
  }
  cel(ctx, col, { shadeX: R * 0.35 });
}

function hairCapPath(ctx, R, c, fringeY) {
  ctx.moveTo(-R * 1.06, c + R * 0.05);
  ctx.bezierCurveTo(-R * 1.2, c - R * 1.25, R * 1.2, c - R * 1.25, R * 1.06, c + R * 0.05);
  ctx.quadraticCurveTo(R * 0.85, fringeY - R * 0.15, R * 0.5, fringeY);
  ctx.quadraticCurveTo(0, fringeY - R * 0.2, -R * 0.5, fringeY);
  ctx.quadraticCurveTo(-R * 0.85, fringeY - R * 0.15, -R * 1.06, c + R * 0.05);
  ctx.closePath();
}

function drawHairFront(ctx, s, m) {
  const R = m.headR;
  const c = m.headCY;
  const col = s.hairColor;
  const capOpts = { shadeX: R * 0.35, bounds: [-R * 2, c - R * 3, R * 4, R * 5] };
  ctx.beginPath();
  switch (s.hair) {
    case 'bald':
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(-R * 0.4, c - R * 0.62, R * 0.28, R * 0.14, -0.5, 0, Math.PI * 2); ctx.fill();
      // Haarkranz an den Seiten
      ctx.beginPath();
      ctx.ellipse(-R * 0.98, c - R * 0.15, R * 0.18, R * 0.38, 0, 0, Math.PI * 2);
      ctx.ellipse(R * 0.98, c - R * 0.15, R * 0.18, R * 0.38, 0, 0, Math.PI * 2);
      fs(ctx, col, 1.6);
      return;
    case 'buzz':
      ctx.moveTo(-R * 1.02, c - R * 0.05);
      ctx.bezierCurveTo(-R * 1.1, c - R * 1.2, R * 1.1, c - R * 1.2, R * 1.02, c - R * 0.05);
      ctx.quadraticCurveTo(0, c - R * 0.72, -R * 1.02, c - R * 0.05);
      cel(ctx, col, { ...capOpts, lw: 1.8 });
      return;
    case 'spiky':
      ctx.moveTo(-R * 1.08, c + R * 0.05);
      for (let i = 0; i <= 6; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        const r1 = R * 1.05;
        const r2 = R * 1.55;
        const a2 = a + Math.PI / 12;
        ctx.lineTo(Math.cos(a) * r1, c - R * 0.15 + Math.sin(a) * r1);
        if (i < 6) ctx.lineTo(Math.cos(a2) * r2, c - R * 0.15 + Math.sin(a2) * r2 * 0.95);
      }
      ctx.quadraticCurveTo(R * 0.6, c - R * 0.55, R * 0.2, c - R * 0.35);
      ctx.lineTo(0, c - R * 0.6);
      ctx.lineTo(-R * 0.3, c - R * 0.32);
      ctx.quadraticCurveTo(-R * 0.8, c - R * 0.5, -R * 1.08, c + R * 0.05);
      ctx.closePath();
      cel(ctx, col, capOpts);
      return;
    case 'mohawk':
      ctx.moveTo(-R * 0.28, c - R * 0.7);
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        ctx.lineTo(-R * 0.36 + t * R * 0.72, c - R * (1.75 - Math.abs(t - 0.5) * 0.6));
        if (i < 5) ctx.lineTo(-R * 0.29 + (t + 0.1) * R * 0.72, c - R * 1.05);
      }
      ctx.lineTo(R * 0.28, c - R * 0.7);
      ctx.closePath();
      cel(ctx, col, capOpts);
      return;
    case 'bob':
      ctx.moveTo(-R * 1.12, c + R * 0.3);
      ctx.bezierCurveTo(-R * 1.25, c - R * 1.3, R * 1.25, c - R * 1.3, R * 1.12, c + R * 0.3);
      ctx.lineTo(R * 0.9, c - R * 0.2);
      ctx.lineTo(-R * 0.9, c - R * 0.2);
      ctx.closePath();
      cel(ctx, col, capOpts);
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) { ctx.moveTo(i * R * 0.25, c - R * 0.2); ctx.lineTo(i * R * 0.27, c - R * 0.55); }
      ctx.strokeStyle = shade(col, -0.25); ctx.lineWidth = 1; ctx.stroke();
      return;
    case 'long':
    case 'wavy':
      ctx.moveTo(-R * 1.1, c + R * 0.5);
      ctx.bezierCurveTo(-R * 1.25, c - R * 1.3, R * 1.25, c - R * 1.3, R * 1.1, c + R * 0.5);
      ctx.quadraticCurveTo(R * 0.6, c - R * 0.2, R * 0.05, c - R * 0.72);
      ctx.quadraticCurveTo(-R * 0.6, c - R * 0.2, -R * 1.1, c + R * 0.5);
      ctx.closePath();
      cel(ctx, col, capOpts);
      return;
    case 'afro':
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * 1.08 + (i / 6) * Math.PI * 0.84;
        circle(ctx, Math.cos(a) * R * 0.92, c - R * 0.1 + Math.sin(a) * R * 0.85, R * 0.34);
      }
      ctx.fillStyle = col; ctx.fill();
      return;
    case 'curly':
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 1.02 + (i / 8) * Math.PI * 0.96;
        circle(ctx, Math.cos(a) * R * 0.98, c - R * 0.12 + Math.sin(a) * R * 0.95, R * 0.3);
      }
      cel(ctx, col, { ...capOpts, lw: 1.8 });
      ctx.beginPath();
      ctx.ellipse(0, c - R * 0.62, R * 0.9, R * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.fill();
      return;
    case 'sidepart':
      ctx.moveTo(-R * 1.06, c + R * 0.05);
      ctx.bezierCurveTo(-R * 1.2, c - R * 1.3, R * 1.2, c - R * 1.3, R * 1.06, c + R * 0.05);
      ctx.quadraticCurveTo(R * 0.9, c - R * 0.55, R * 0.3, c - R * 0.62);
      ctx.quadraticCurveTo(-R * 0.4, c - R * 0.5, -R * 0.75, c - R * 0.15);
      ctx.quadraticCurveTo(-R * 0.95, c - R * 0.1, -R * 1.06, c + R * 0.05);
      ctx.closePath();
      cel(ctx, col, capOpts);
      ctx.beginPath(); ctx.moveTo(-R * 0.35, c - R * 1.0); ctx.quadraticCurveTo(-R * 0.25, c - R * 0.7, -R * 0.55, c - R * 0.35);
      ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 1.2; ctx.stroke();
      return;
    case 'quiff':
      ctx.moveTo(-R * 1.04, c);
      ctx.bezierCurveTo(-R * 1.1, c - R * 1.1, -R * 0.4, c - R * 1.25, -R * 0.1, c - R * 1.05);
      ctx.bezierCurveTo(R * 0.2, c - R * 1.75, R * 1.5, c - R * 1.6, R * 1.05, c - R * 0.55);
      ctx.lineTo(R * 1.06, c);
      ctx.quadraticCurveTo(R * 0.6, c - R * 0.5, 0, c - R * 0.55);
      ctx.quadraticCurveTo(-R * 0.7, c - R * 0.5, -R * 1.04, c);
      ctx.closePath();
      cel(ctx, col, capOpts);
      return;
    case 'bun':
    case 'topknot': {
      hairCapPath(ctx, R, c, c - R * 0.48);
      cel(ctx, col, capOpts);
      ctx.beginPath();
      const br = s.hair === 'bun' ? R * 0.45 : R * 0.3;
      circle(ctx, 0, c - R * 1.08 - br * 0.6, br);
      cel(ctx, col, { ...capOpts, shadeX: br * 0.3 });
      ctx.beginPath(); rr(ctx, -br * 0.6, c - R * 1.12, br * 1.2, 3, 1.5); fs(ctx, '#e35d6a', 1.2);
      return;
    }
    case 'pigtails':
      hairCapPath(ctx, R, c, c - R * 0.35);
      cel(ctx, col, capOpts);
      ctx.fillStyle = '#e35d6a';
      ctx.beginPath(); circle(ctx, -R * 1.08, c - R * 0.02, 2.4); circle(ctx, R * 1.08, c - R * 0.02, 2.4); ctx.fill();
      return;
    case 'ponytail':
      hairCapPath(ctx, R, c, c - R * 0.5);
      cel(ctx, col, capOpts);
      return;
    default: // short
      hairCapPath(ctx, R, c, c - R * 0.42);
      cel(ctx, col, capOpts);
  }
}

function drawHairBackView(ctx, s, m) {
  const R = m.headR;
  const c = m.headCY;
  const col = s.hairColor;
  const opts = { shadeX: R * 0.35, bounds: [-R * 2, c - R * 3, R * 4, R * 6] };
  if (s.hair === 'bald') return;
  if (s.hair === 'mohawk') { drawHairFront(ctx, s, m); return; }
  drawHairBack(ctx, s, m);
  ctx.beginPath();
  const low = { buzz: 0.3, short: 0.55, spiky: 0.55, sidepart: 0.55, quiff: 0.5, curly: 0.6, bun: 0.65, topknot: 0.65, ponytail: 0.6, pigtails: 0.6 }[s.hair] ?? 0.85;
  ctx.moveTo(-R * 1.06, c + R * low * 0.6);
  ctx.bezierCurveTo(-R * 1.25, c - R * 1.3, R * 1.25, c - R * 1.3, R * 1.06, c + R * low * 0.6);
  ctx.quadraticCurveTo(0, c + R * (low + 0.25), -R * 1.06, c + R * low * 0.6);
  ctx.closePath();
  cel(ctx, col, { ...opts, lw: s.hair === 'buzz' ? 1.6 : LW });
  if (s.hair === 'bun' || s.hair === 'topknot') {
    const br = s.hair === 'bun' ? R * 0.45 : R * 0.3;
    ctx.beginPath(); circle(ctx, 0, c - R * 1.08 - br * 0.6, br); cel(ctx, col, opts);
  }
  if (s.hair === 'spiky') {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * 1.15 + (i / 4) * Math.PI * 0.7;
      ctx.moveTo(Math.cos(a - 0.12) * R * 1.0, c - R * 0.1 + Math.sin(a - 0.12) * R);
      ctx.lineTo(Math.cos(a) * R * 1.5, c - R * 0.1 + Math.sin(a) * R * 1.45);
      ctx.lineTo(Math.cos(a + 0.12) * R * 1.0, c - R * 0.1 + Math.sin(a + 0.12) * R);
    }
    fs(ctx, col, 1.8);
  }
}

// ---------------------------------------------------------------------------------------------
// Kopfbedeckungen
// ---------------------------------------------------------------------------------------------
function drawHeadwear(ctx, s, m, back) {
  const R = m.headR;
  const c = m.headCY;
  const col = s.headwearColor;
  const opts = { shadeX: R * 0.3, bounds: [-R * 3, c - R * 4, R * 6, R * 6] };
  ctx.beginPath();
  switch (s.headwear) {
    case 'cap':
    case 'capBack':
    case 'driverCap': {
      const driver = s.headwear === 'driverCap';
      ctx.moveTo(-R * 1.08, c - R * 0.28);
      ctx.bezierCurveTo(-R * 1.15, c - R * (driver ? 1.45 : 1.38), R * 1.15, c - R * (driver ? 1.45 : 1.38), R * 1.08, c - R * 0.28);
      ctx.closePath();
      if (driver) {
        ctx.moveTo(-R * 1.15, c - R * 1.12);
        ctx.lineTo(R * 1.15, c - R * 1.12);
      }
      cel(ctx, col, opts);
      if (driver) {
        // flacher Deckel + goldenes Band + Flügelrad-Abzeichen
        ctx.beginPath(); ctx.ellipse(0, c - R * 1.12, R * 1.18, R * 0.22, 0, 0, Math.PI * 2); fs(ctx, shade(col, 0.12), 2);
        ctx.beginPath(); rr(ctx, -R * 1.05, c - R * 0.5, R * 2.1, R * 0.2, 2); fs(ctx, '#e6b53d', 1.4);
        if (!back) {
          ctx.beginPath(); circle(ctx, 0, c - R * 0.78, R * 0.17); fs(ctx, '#e6b53d', 1.2);
          ctx.beginPath();
          ctx.moveTo(-R * 0.17, c - R * 0.8); ctx.quadraticCurveTo(-R * 0.45, c - R * 0.95, -R * 0.6, c - R * 0.82); ctx.quadraticCurveTo(-R * 0.4, c - R * 0.75, -R * 0.17, c - R * 0.74);
          ctx.moveTo(R * 0.17, c - R * 0.8); ctx.quadraticCurveTo(R * 0.45, c - R * 0.95, R * 0.6, c - R * 0.82); ctx.quadraticCurveTo(R * 0.4, c - R * 0.75, R * 0.17, c - R * 0.74);
          fs(ctx, '#e6b53d', 1);
          ctx.beginPath(); ctx.ellipse(0, c - R * 0.3, R * 1.0, R * 0.2, 0, 0, Math.PI); fs(ctx, '#1d2233', 1.8);
        }
        return;
      }
      ctx.beginPath(); circle(ctx, 0, c - R * 1.05, 2); fs(ctx, shade(col, -0.2), 1.2);
      if (!back && s.headwear === 'cap') {
        ctx.beginPath(); ctx.ellipse(R * 0.35, c - R * 0.3, R * 1.0, R * 0.2, 0.08, 0, Math.PI * 2); fs(ctx, shade(col, -0.15), 2);
        ctx.beginPath(); circle(ctx, -R * 0.1, c - R * 0.72, R * 0.18); fs(ctx, '#fafaf6', 1.2);
      } else if (!back) {
        ctx.beginPath(); rr(ctx, -R * 0.35, c - R * 0.45, R * 0.7, R * 0.2, 2); fs(ctx, shade(col, -0.25), 1.4);
      } else if (s.headwear === 'capBack') {
        ctx.beginPath(); ctx.ellipse(-R * 0.35, c - R * 0.32, R * 0.95, R * 0.2, -0.08, 0, Math.PI * 2); fs(ctx, shade(col, -0.15), 2);
      }
      return;
    }
    case 'bucket':
      ctx.moveTo(-R * 0.95, c - R * 0.45);
      ctx.bezierCurveTo(-R * 1.0, c - R * 1.4, R * 1.0, c - R * 1.4, R * 0.95, c - R * 0.45);
      ctx.closePath();
      cel(ctx, col, opts);
      ctx.beginPath();
      ctx.moveTo(-R * 0.98, c - R * 0.52);
      ctx.lineTo(R * 0.98, c - R * 0.52);
      ctx.lineTo(R * 1.38, c - R * 0.12);
      ctx.quadraticCurveTo(0, c + R * 0.02, -R * 1.38, c - R * 0.12);
      ctx.closePath();
      cel(ctx, shade(col, -0.05), opts);
      return;
    case 'straw':
      ctx.ellipse(0, c - R * 0.55, R * 1.95, R * 0.42, 0, 0, Math.PI * 2);
      cel(ctx, '#e8c779', opts);
      ctx.beginPath();
      ctx.moveTo(-R * 0.85, c - R * 0.6);
      ctx.bezierCurveTo(-R * 0.9, c - R * 1.55, R * 0.9, c - R * 1.55, R * 0.85, c - R * 0.6);
      ctx.closePath();
      cel(ctx, '#e8c779', opts);
      ctx.beginPath(); rr(ctx, -R * 0.86, c - R * 0.86, R * 1.72, R * 0.24, 2); fs(ctx, col, 1.4);
      return;
    case 'ngob': {
      // Thailändischer Kegelhut (งอบ) mit Flechtstruktur
      ctx.moveTo(0, c - R * 2.0);
      ctx.lineTo(R * 1.95, c - R * 0.55);
      ctx.quadraticCurveTo(0, c - R * 0.25, -R * 1.95, c - R * 0.55);
      ctx.closePath();
      cel(ctx, '#d9b56a', { ...opts, shadeX: R * 0.2 });
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, c - R * 2.0); ctx.lineTo(R * 1.95, c - R * 0.55); ctx.quadraticCurveTo(0, c - R * 0.25, -R * 1.95, c - R * 0.55); ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = 'rgba(120,80,30,0.45)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        ctx.moveTo(-R * 1.95 * t, c - R * 2.0 + R * 1.45 * t);
        ctx.quadraticCurveTo(0, c - R * 2.0 + R * 1.65 * t, R * 1.95 * t, c - R * 2.0 + R * 1.45 * t);
      }
      for (let i = -4; i <= 4; i++) { ctx.moveTo(0, c - R * 2.0); ctx.lineTo(i * R * 0.45, c - R * 0.3); }
      ctx.stroke();
      ctx.restore();
      if (!back) {
        ctx.beginPath();
        ctx.moveTo(-R * 0.9, c - R * 0.45); ctx.quadraticCurveTo(0, c + R * 1.3, R * 0.9, c - R * 0.45);
        ctx.strokeStyle = '#8a5a3c'; ctx.lineWidth = 1; ctx.stroke();
      }
      return;
    }
    case 'beanie':
      ctx.moveTo(-R * 1.05, c - R * 0.35);
      ctx.bezierCurveTo(-R * 1.15, c - R * 1.55, R * 1.15, c - R * 1.55, R * 1.05, c - R * 0.35);
      ctx.closePath();
      cel(ctx, col, opts);
      ctx.beginPath(); rr(ctx, -R * 1.1, c - R * 0.58, R * 2.2, R * 0.36, 4); fs(ctx, shade(col, -0.12), 2);
      ctx.beginPath(); circle(ctx, 0, c - R * 1.3, R * 0.26); fs(ctx, '#fafaf6', 1.8);
      return;
    case 'headband':
      ctx.moveTo(-R * 1.04, c - R * 0.45);
      ctx.quadraticCurveTo(0, c - R * 0.9, R * 1.04, c - R * 0.45);
      ctx.lineTo(R * 1.02, c - R * 0.22);
      ctx.quadraticCurveTo(0, c - R * 0.66, -R * 1.02, c - R * 0.22);
      ctx.closePath();
      fs(ctx, col, 1.8);
      return;
    case 'garland': {
      // Mongkhon – traditionelles Muay-Thai-Kopfband
      ctx.moveTo(-R * 1.06, c - R * 0.42);
      ctx.quadraticCurveTo(0, c - R * 0.95, R * 1.06, c - R * 0.42);
      ctx.lineTo(R * 1.04, c - R * 0.14);
      ctx.quadraticCurveTo(0, c - R * 0.64, -R * 1.04, c - R * 0.14);
      ctx.closePath();
      fs(ctx, '#f4efe2', 2);
      ctx.beginPath();
      for (let i = -4; i <= 4; i++) { ctx.moveTo(i * R * 0.24, c - R * 0.66 + Math.abs(i) * 1.2); ctx.lineTo(i * R * 0.24 + 2, c - R * 0.38 + Math.abs(i) * 1.2); }
      ctx.strokeStyle = '#d9483b'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(R * 0.9, c - R * 0.45); ctx.quadraticCurveTo(R * 1.7, c - R * 1.1, R * 1.5, c - R * 1.6);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#f4efe2'; ctx.lineWidth = 3; ctx.stroke();
      return;
    }
    case 'flower': {
      // Frangipani hinter dem Ohr
      const fx = R * 0.85;
      const fy = c - R * 0.55;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - 0.3;
        ctx.beginPath();
        ctx.ellipse(fx + Math.cos(a) * 4.2, fy + Math.sin(a) * 4.2, 4.6, 2.8, a, 0, Math.PI * 2);
        fs(ctx, col === '#fafaf6' || col === '#f4ead2' ? '#fffaf0' : shade(col, 0.35), 1.3);
      }
      ctx.beginPath(); circle(ctx, fx, fy, 2.6); fs(ctx, '#f6c945', 1.1);
      return;
    }
    case 'bandana':
      ctx.moveTo(-R * 1.08, c - R * 0.2);
      ctx.bezierCurveTo(-R * 1.18, c - R * 1.4, R * 1.18, c - R * 1.4, R * 1.08, c - R * 0.2);
      ctx.quadraticCurveTo(0, c - R * 0.55, -R * 1.08, c - R * 0.2);
      ctx.closePath();
      cel(ctx, col, opts);
      ctx.fillStyle = '#fafaf6';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); circle(ctx, -R * 0.7 + i * R * 0.28, c - R * 0.75 - (i % 2) * R * 0.25, 1.1); ctx.fill(); }
      ctx.beginPath();
      ctx.moveTo(R * 1.0, c - R * 0.25); ctx.lineTo(R * 1.55, c - R * 0.05); ctx.lineTo(R * 1.35, c + R * 0.25); ctx.closePath();
      ctx.moveTo(R * 1.0, c - R * 0.25); ctx.lineTo(R * 1.6, c - R * 0.45); ctx.lineTo(R * 1.55, c - R * 0.15); ctx.closePath();
      fs(ctx, shade(col, -0.1), 1.6);
      return;
    case 'visor':
      ctx.moveTo(-R * 1.05, c - R * 0.48);
      ctx.quadraticCurveTo(0, c - R * 0.9, R * 1.05, c - R * 0.48);
      ctx.lineTo(R * 1.04, c - R * 0.26);
      ctx.quadraticCurveTo(0, c - R * 0.66, -R * 1.04, c - R * 0.26);
      ctx.closePath();
      fs(ctx, col, 1.8);
      if (!back) { ctx.beginPath(); ctx.ellipse(R * 0.25, c - R * 0.4, R * 1.05, R * 0.24, 0.06, Math.PI, 0); ctx.closePath(); fs(ctx, rgba('#3fb8a8', 0.85), 1.8); }
      return;
    case 'helmet':
      ctx.moveTo(-R * 1.15, c - R * 0.05);
      ctx.bezierCurveTo(-R * 1.25, c - R * 1.6, R * 1.25, c - R * 1.6, R * 1.15, c - R * 0.05);
      ctx.quadraticCurveTo(0, c - R * 0.55, -R * 1.15, c - R * 0.05);
      ctx.closePath();
      cel(ctx, col, opts);
      ctx.beginPath(); rr(ctx, -R * 0.18, c - R * 1.32, R * 0.36, R * 0.82, 3); fs(ctx, '#fafaf6', 1.4);
      if (!back) { ctx.beginPath(); ctx.moveTo(-R * 1.0, c - R * 0.25); ctx.quadraticCurveTo(0, c - R * 0.62, R * 1.0, c - R * 0.25); ctx.strokeStyle = '#2b2230'; ctx.lineWidth = 3; ctx.stroke(); }
      return;
    case 'beret':
      ctx.ellipse(-R * 0.15, c - R * 0.82, R * 1.18, R * 0.42, -0.18, 0, Math.PI * 2);
      cel(ctx, col, opts);
      ctx.beginPath(); circle(ctx, -R * 0.1, c - R * 1.25, 2); fs(ctx, col, 1.4);
      return;
    case 'catEars':
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * R * 0.35, c - R * 0.9);
        ctx.lineTo(sx * R * 0.85, c - R * 1.55);
        ctx.lineTo(sx * R * 0.95, c - R * 0.6);
        ctx.closePath();
        fs(ctx, col, 2);
        ctx.beginPath();
        ctx.moveTo(sx * R * 0.5, c - R * 0.88);
        ctx.lineTo(sx * R * 0.82, c - R * 1.32);
        ctx.lineTo(sx * R * 0.86, c - R * 0.75);
        ctx.closePath();
        ctx.fillStyle = '#f5a3c0'; ctx.fill();
      }
      return;
    case 'headphones':
      ctx.arc(0, c - R * 0.1, R * 1.12, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6.5; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 3.6; ctx.stroke();
      ctx.beginPath(); rr(ctx, -R * 1.32, c - R * 0.35, R * 0.45, R * 0.75, 4); rr(ctx, R * 0.87, c - R * 0.35, R * 0.45, R * 0.75, 4);
      fs(ctx, col, 2);
      ctx.beginPath(); circle(ctx, -R * 1.1, c, 2); circle(ctx, R * 1.1, c, 2); ctx.fillStyle = '#5ee0c8'; ctx.fill();
      return;
    default:
  }
}

function drawGlasses(ctx, s, m) {
  const R = m.headR;
  const ey = m.headCY + R * 0.14;
  const ex = R * 0.37;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUTLINE;
  switch (s.glasses) {
    case 'round':
      ctx.beginPath(); circle(ctx, -ex, ey, 5); circle(ctx, ex, ey, 5);
      ctx.fillStyle = 'rgba(200,230,255,0.25)'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-ex + 5, ey); ctx.quadraticCurveTo(0, ey - 2, ex - 5, ey); ctx.stroke();
      break;
    case 'square':
    case 'nerd':
      ctx.beginPath(); rr(ctx, -ex - 5.4, ey - 4.2, 10.8, 8.4, 2); rr(ctx, ex - 5.4, ey - 4.2, 10.8, 8.4, 2);
      ctx.fillStyle = 'rgba(200,230,255,0.22)'; ctx.fill();
      ctx.lineWidth = s.glasses === 'nerd' ? 2.6 : 1.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-ex + 5.4, ey - 1); ctx.lineTo(ex - 5.4, ey - 1); ctx.stroke();
      break;
    case 'sun':
      ctx.beginPath();
      ctx.moveTo(-ex - 6, ey - 3.5); ctx.lineTo(-ex + 5.5, ey - 3.5); ctx.quadraticCurveTo(-ex + 5, ey + 5, -ex - 1, ey + 4.5); ctx.quadraticCurveTo(-ex - 6, ey + 3, -ex - 6, ey - 3.5);
      ctx.moveTo(ex + 6, ey - 3.5); ctx.lineTo(ex - 5.5, ey - 3.5); ctx.quadraticCurveTo(ex - 5, ey + 5, ex + 1, ey + 4.5); ctx.quadraticCurveTo(ex + 6, ey + 3, ex + 6, ey - 3.5);
      fs(ctx, '#23202b', 1.6);
      ctx.beginPath(); ctx.moveTo(-ex + 5.5, ey - 3); ctx.lineTo(ex - 5.5, ey - 3); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-ex - 3.5, ey - 1.5); ctx.lineTo(-ex - 1, ey - 1.5); ctx.moveTo(ex - 3, ey - 1.5); ctx.lineTo(ex - 0.5, ey - 1.5); ctx.stroke();
      break;
    case 'heart':
      for (const x of [-ex, ex]) {
        ctx.beginPath();
        ctx.moveTo(x, ey + 4.5);
        ctx.bezierCurveTo(x - 7.5, ey - 1, x - 3.5, ey - 6.5, x, ey - 2.5);
        ctx.bezierCurveTo(x + 3.5, ey - 6.5, x + 7.5, ey - 1, x, ey + 4.5);
        fs(ctx, '#ef5f8f', 1.5);
      }
      ctx.beginPath(); ctx.moveTo(-ex + 4, ey - 2); ctx.lineTo(ex - 4, ey - 2); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke();
      break;
    default:
  }
}

// ---------------------------------------------------------------------------------------------
// Live gezeichnete Teile: Beine, Arme, Gegenstände
// ---------------------------------------------------------------------------------------------
const HAND_ITEMS = new Set(['signalFlag', 'camera', 'bubbletea', 'coconut', 'fan', 'umbrella', 'selfiestick', 'plushElephant', 'icecream', 'phone', 'map', 'durian', 'flag', 'skewer']);

/**
 * Zeichnet eine komplette Figur.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} av   Ergebnis von buildAvatar
 * @param {object} p    Pose: { x, y, scale, facing (1|-1), view ('front'|'back'), walk (Phase in rad, oder null),
 *                       wave (0..1), waveT, armUp, bob, alpha, noLegs }
 */
export function drawFigure(ctx, av, p) {
  const { spec: s, m } = av;
  const facing = p.facing || 1;
  const back = p.view === 'back';
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scale * facing, p.scale);
  if (p.alpha != null && p.alpha < 1) ctx.globalAlpha = p.alpha;
  const bob = p.bob || 0;

  const walking = p.walk != null;
  const swing = walking ? Math.sin(p.walk) : 0;

  // Rollkoffer (hinter der Figur)
  if (s.accessory === 'suitcase' && !p.noLegs) drawSuitcase(ctx, s, m, walking, back);

  // Beine
  if (!p.noLegs) {
    const hy = m.hipY + 3 + bob;
    const hx = m.torsoW * 0.2;
    const step = walking ? 7 : 0;
    const lift = walking ? Math.max(0, Math.cos(p.walk)) * 3 : 0;
    const lift2 = walking ? Math.max(0, -Math.cos(p.walk)) * 3 : 0;
    drawLeg(ctx, s, m, av.skin, -hx, hy, -hx - swing * step, -lift, back);
    drawLeg(ctx, s, m, av.skin, hx, hy, hx + swing * step, -lift2, back);
  }

  // Oberkörper-Sprite
  const spr = back && av.back ? av.back : av.front;
  ctx.drawImage(spr, -av.ox, -av.oy + bob, spr.width / av.unitPx, spr.height / av.unitPx);

  // Arme
  const sy = m.shoulderY + 4 + bob;
  const sx = m.torsoW * 0.5 - 2.5;
  const L = m.armLen;
  const sleeve = SLEEVES[s.top] ?? 0.4;
  const sleeveCol = s.top === 'overalls' ? s.topColor : s.topColor;
  let aL = 0.16;
  let aR = -0.16;
  if (walking) { aL = 0.12 + swing * 0.5; aR = -0.12 + swing * 0.5; }
  // in Einheiten des Bildschirms: rechte Hand = +x
  const hasItem = HAND_ITEMS.has(s.accessory) && !back;
  if (hasItem && !walking) aR = -0.75; // Gegenstand vor dem Körper halten
  if (p.armUp) aR = -2.9 + Math.sin((p.waveT || 0) * 14) * 0.08;
  if (p.wave > 0) {
    const w = Math.sin((p.waveT || 0) * 11) * 0.45;
    aR = -2.35 - w * p.wave;
    if (p.wave < 1) aR = -0.16 + (aR + 0.16) * p.wave;
  }
  if (p.bothUp) { aL = 2.6 + Math.sin((p.waveT || 0) * 12) * 0.25; aR = -2.6 - Math.sin((p.waveT || 0) * 12) * 0.25; }

  // Chibi: erhobene Arme müssen am großen Kopf vorbei reichen -> länger und seitlicher
  // Bei Chibis setzt der erhobene Arm am Kopfrand an und geht außen am Kopf nach oben.
  let LL = L;
  let LR = L;
  let sxL = -sx;
  let sxR = sx;
  let syL = sy;
  let syR = sy;
  if (av.chibi) {
    const edge = m.headR * m.headF * 0.86;
    const up = m.armLen * 1.45;
    const wob = Math.sin((p.waveT || 0) * 11) * 0.32;
    if (p.wave > 0 || p.armUp) {
      const k = Math.min(1, p.wave || 1);
      sxR = sx + (edge - sx) * k;
      syR = sy - 4 * k;
      LR = L + (up - L) * k;
      aR = -0.16 + (-2.75 - (p.wave ? wob : 0) + 0.16) * k;
    }
    if (p.bothUp) {
      sxL = -edge; sxR = edge; syL = syR = sy - 4; LL = LR = up;
      aL = 2.7 + Math.sin((p.waveT || 0) * 12) * 0.18;
      aR = -2.7 - Math.sin((p.waveT || 0) * 12) * 0.18;
    }
  }
  // Sitzende/lehnende Chibis (Waggon, Lokfenster): ruhende Arme sind vom großen Kopf verdeckt
  const seated = av.chibi && p.noLegs;
  const rightUp = p.wave > 0 || p.armUp || p.bothUp;
  if (!seated || p.bothUp) drawArm(ctx, sxL, syL, aL, LL, sleeve, sleeveCol, av.skin, s);
  const handR = !seated || rightUp || hasItem
    ? drawArm(ctx, sxR, syR, aR, LR, sleeve, sleeveCol, av.skin, s)
    : { x: sxR, y: syR };
  if (hasItem && !p.noItem) drawHandItem(ctx, s, handR.x, handR.y, aR);
  ctx.restore();
}

function drawLeg(ctx, s, m, skin, hx, hy, fx, lift, back) {
  const fy = lift;
  const frac = PANTS[s.bottom] ?? 0.45;
  const wide = s.bottom === 'elephant' || s.bottom === 'muaythai';
  const w = m.legW + (wide ? 3 : 0);
  // Gesamtes Bein mit Kontur
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(fx, fy - 3);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + 4.6; ctx.stroke();
  ctx.strokeStyle = skin; ctx.lineWidth = w - (wide ? 3 : 0); ctx.stroke();
  if (frac > 0) {
    const ex = hx + (fx - hx) * frac;
    const ey = hy + (fy - 3 - hy) * frac;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey);
    ctx.lineCap = frac >= 1 ? 'round' : 'butt';
    ctx.strokeStyle = s.bottomColor; ctx.lineWidth = w; ctx.stroke();
    if (frac < 1) {
      ctx.beginPath(); ctx.moveTo(ex - w / 2 - 0.4, ey); ctx.lineTo(ex + w / 2 + 0.4, ey);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke();
    }
    if (s.bottom === 'elephant') {
      ctx.fillStyle = shade(s.bottomColor, 0.45);
      for (let t = 0.2; t < 0.95; t += 0.3) { ctx.beginPath(); circle(ctx, hx + (fx - hx) * t, hy + (fy - hy) * t, 1.2); ctx.fill(); }
    }
    if (s.bottom === 'jeans') {
      ctx.beginPath(); ctx.moveTo(hx + 1.5, hy + 2); ctx.lineTo(fx + 1.5, fy - 5);
      ctx.strokeStyle = shade(s.bottomColor, 0.2); ctx.lineWidth = 0.8; ctx.stroke();
    }
  }
  // Schuh
  ctx.beginPath();
  const dir = back ? 0 : 2;
  if (s.shoes === 'flipflops' || s.shoes === 'sandals') {
    ctx.ellipse(fx + dir * 0.6, fy - 0.8, w * 0.75, 2, 0, 0, Math.PI * 2);
    fs(ctx, s.shoeColor, 1.6);
    ctx.beginPath(); ctx.moveTo(fx - 2, fy - 2.5); ctx.lineTo(fx + 1, fy - 0.5); ctx.lineTo(fx + 3, fy - 2.5);
    ctx.strokeStyle = shade(s.shoeColor, -0.35); ctx.lineWidth = 1.2; ctx.stroke();
  } else {
    const hgt = s.shoes === 'boots' ? 7 : 4.6;
    rr(ctx, fx - w * 0.62 + dir * 0.5, fy - hgt, w * 1.25 + dir, hgt, 2.2);
    fs(ctx, s.shoeColor, 1.8);
    if (s.shoes === 'sneakers') { ctx.beginPath(); ctx.moveTo(fx - w * 0.55, fy - 1.2); ctx.lineTo(fx + w * 0.7, fy - 1.2); ctx.strokeStyle = '#d9483b'; ctx.lineWidth = 1; ctx.stroke(); }
  }
}

function drawArm(ctx, sx, sy, angle, L, sleeve, sleeveCol, skin, s) {
  // angle: 0 = senkrecht nach unten, positiv = nach links (gegen den Uhrzeigersinn)
  const dx = Math.sin(angle) * (sx < 0 ? -1 : 1) * -1;
  const ex = sx + Math.sin(-angle) * L * (sx < 0 ? 1 : 1);
  const ey = sy + Math.cos(angle) * L;
  void dx;
  const w = 6.6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + 4.6; ctx.stroke();
  ctx.strokeStyle = skin; ctx.lineWidth = w; ctx.stroke();
  if (sleeve > 0) {
    const mx = sx + (ex - sx) * sleeve;
    const my = sy + (ey - sy) * sleeve;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my);
    ctx.lineCap = sleeve >= 1 ? 'round' : 'butt';
    ctx.strokeStyle = sleeveCol; ctx.lineWidth = w + (sleeve >= 1 ? 0 : 1.6); ctx.stroke();
    if (sleeve < 1) {
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my);
      ctx.strokeStyle = 'rgba(0,0,0,0)';
    }
  }
  // Hand
  ctx.beginPath(); circle(ctx, ex, ey, 4); fs(ctx, skin, 1.8);
  void s;
  return { x: ex, y: ey };
}

function drawSuitcase(ctx, s, m, walking, back) {
  const x = back ? -m.torsoW * 0.75 : m.torsoW * 0.62 + 6;
  const w = 15;
  const h = 20;
  ctx.beginPath();
  rr(ctx, x, -h - 3, w, h, 3);
  cel(ctx, s.accColor, { shadeX: x + w * 0.6, lw: 2 });
  ctx.beginPath();
  ctx.moveTo(x + 4, -h - 3); ctx.lineTo(x + 4, -h - 12); ctx.lineTo(x + w - 4, -h - 12); ctx.lineTo(x + w - 4, -h - 3);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 3, -h * 0.55 - 3); ctx.lineTo(x + w - 3, -h * 0.55 - 3);
  ctx.strokeStyle = shade(s.accColor, -0.35); ctx.lineWidth = 1.2; ctx.stroke();
  // Aufkleber "TH"
  ctx.beginPath(); rr(ctx, x + 3, -h + 2, 7, 5, 1); fs(ctx, '#f4ead2', 1);
  ctx.fillStyle = '#2d3e6e'; ctx.fillRect(x + 3.5, -h + 3.8, 6, 1.2);
  ctx.fillStyle = OUTLINE;
  ctx.beginPath(); circle(ctx, x + 3, -2, 2); circle(ctx, x + w - 3, -2, 2); ctx.fill();
  void walking;
}

function drawHandItem(ctx, s, hx, hy, armAngle) {
  const col = s.accColor;
  ctx.save();
  ctx.translate(hx, hy);
  switch (s.accessory) {
    case 'bubbletea':
      ctx.beginPath(); ctx.moveTo(-4.5, -12); ctx.lineTo(4.5, -12); ctx.lineTo(3.4, 2); ctx.lineTo(-3.4, 2); ctx.closePath();
      fs(ctx, '#e9d2b0', 1.6);
      ctx.fillStyle = '#3a2a22';
      for (const [px, py] of [[-1.8, -0.5], [1.2, -1], [0, -3], [-1, 0.6], [2, 0.2]]) { ctx.beginPath(); circle(ctx, px, py, 1); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, -12, 5, 2.2, 0, Math.PI, 0); fs(ctx, 'rgba(255,255,255,0.8)', 1.4);
      limb(ctx, 1, -13, 3, -21, 1.6, col, 1.2);
      break;
    case 'coconut':
      ctx.beginPath(); circle(ctx, 0, -6, 7); cel(ctx, '#6fa84a', { shadeX: 2 });
      ctx.beginPath(); ctx.ellipse(0, -11.5, 4.5, 1.8, 0, 0, Math.PI * 2); fs(ctx, '#f4f0e0', 1.2);
      limb(ctx, 1, -12, 4, -20, 1.4, '#f2a531', 1);
      ctx.beginPath(); ctx.moveTo(-2, -12); ctx.lineTo(-2, -22); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-2, -27, 4, -20); ctx.closePath(); fs(ctx, col, 1.2);
      break;
    case 'fan': {
      ctx.rotate(-0.4);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 16, -Math.PI * 0.95, -Math.PI * 0.2); ctx.closePath();
      fs(ctx, col, 1.6);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const a = -Math.PI * 0.95 + (i / 6) * Math.PI * 0.75; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); }
      ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 12, -Math.PI * 0.9, -Math.PI * 0.25); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.2; ctx.stroke();
      break;
    }
    case 'umbrella': {
      // Bo-Sang-Papierschirm
      limb(ctx, 0, 4, 0, -44, 1.6, '#8a5a3c', 1.2);
      ctx.beginPath(); ctx.moveTo(-28, -38); ctx.quadraticCurveTo(0, -66, 28, -38); ctx.quadraticCurveTo(0, -44, -28, -38);
      ctx.fillStyle = col; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = shade(col, 0.4); ctx.lineWidth = 1;
      ctx.beginPath(); for (let i = -3; i <= 3; i++) { ctx.moveTo(0, -55); ctx.lineTo(i * 9, -38); } ctx.stroke();
      ctx.fillStyle = shade(col, 0.5);
      ctx.beginPath(); ctx.arc(0, -40, 13, Math.PI, 0); ctx.arc(0, -40, 10, 0, Math.PI, true); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-28, -38); ctx.quadraticCurveTo(0, -66, 28, -38); ctx.quadraticCurveTo(0, -44, -28, -38); fs(ctx, null, 2);
      break;
    }
    case 'selfiestick':
      limb(ctx, 0, 0, 14, -36, 1.8, '#4a4a52', 1.2);
      ctx.save(); ctx.translate(15, -40); ctx.rotate(0.35);
      ctx.beginPath(); rr(ctx, -4, -7, 8, 13, 1.8); fs(ctx, '#2a2a30', 1.4);
      ctx.beginPath(); rr(ctx, -2.8, -5.6, 5.6, 9.6, 1); ctx.fillStyle = '#7fd3f0'; ctx.fill();
      ctx.restore();
      break;
    case 'camera':
      ctx.beginPath(); rr(ctx, -7, -8, 14, 9, 2); fs(ctx, '#2f3038', 1.6);
      ctx.beginPath(); circle(ctx, 1, -3.5, 3.4); fs(ctx, '#5c6070', 1.3);
      ctx.beginPath(); circle(ctx, 1, -3.5, 1.5); ctx.fillStyle = '#9fd8f5'; ctx.fill();
      ctx.beginPath(); rr(ctx, -6, -10, 4, 2.5, 1); fs(ctx, '#2f3038', 1);
      break;
    case 'plushElephant':
      ctx.beginPath(); ctx.ellipse(2, -6, 7, 5.5, 0, 0, Math.PI * 2); fs(ctx, '#a9adb8', 1.6);
      ctx.beginPath(); circle(ctx, -4, -9, 4.5); fs(ctx, '#a9adb8', 1.6);
      ctx.beginPath(); ctx.ellipse(-2, -10, 3, 4, 0.3, 0, Math.PI * 2); fs(ctx, '#c4c7d0', 1.2);
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-11, -3, -9, 0); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3.6; ctx.stroke(); ctx.strokeStyle = '#a9adb8'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); circle(ctx, -5, -10, 0.8); ctx.fillStyle = OUTLINE; ctx.fill();
      ctx.beginPath(); rr(ctx, -1, -12, 8, 3, 1.5); ctx.fillStyle = col; ctx.fill();
      break;
    case 'icecream':
      ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(4, -6); ctx.lineTo(0, 4); ctx.closePath(); fs(ctx, '#e3b673', 1.5);
      ctx.beginPath(); circle(ctx, 0, -9, 4.6); fs(ctx, col, 1.5);
      ctx.beginPath(); circle(ctx, 0.5, -15, 3.8); fs(ctx, '#fff3df', 1.5);
      break;
    case 'phone':
      ctx.beginPath(); rr(ctx, -3.6, -11, 7.2, 12, 1.6); fs(ctx, col, 1.4);
      ctx.beginPath(); rr(ctx, -2.6, -10, 5.2, 9, 0.8); ctx.fillStyle = '#7fd3f0'; ctx.fill();
      break;
    case 'map':
      ctx.rotate(-0.15);
      ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(-3.5, -12); ctx.lineTo(3.5, -14); ctx.lineTo(11, -12); ctx.lineTo(11, 2); ctx.lineTo(3.5, 0); ctx.lineTo(-3.5, 2); ctx.lineTo(-11, 0); ctx.closePath();
      fs(ctx, '#f4ead2', 1.5);
      ctx.beginPath(); ctx.moveTo(-3.5, -12); ctx.lineTo(-3.5, 2); ctx.moveTo(3.5, -14); ctx.lineTo(3.5, 0); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-1, -2, 7, -9); ctx.strokeStyle = '#d9483b'; ctx.setLineDash([1.5, 1.5]); ctx.stroke(); ctx.setLineDash([]);
      break;
    case 'durian':
      ctx.beginPath(); ctx.ellipse(0, -8, 7, 9, 0, 0, Math.PI * 2); cel(ctx, '#9cb83a', { shadeX: 2 });
      ctx.fillStyle = '#6d8a22';
      for (let i = 0; i < 9; i++) { const a = i * 0.7; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 6, -8 + Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 9, -8 + Math.sin(a) * 11); ctx.lineTo(Math.cos(a + 0.25) * 6, -8 + Math.sin(a + 0.25) * 8); ctx.fill(); }
      // Geruchswölkchen
      ctx.strokeStyle = 'rgba(150,170,60,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-3, -20); ctx.quadraticCurveTo(-6, -24, -2, -27); ctx.moveTo(3, -20); ctx.quadraticCurveTo(6, -25, 2, -29); ctx.stroke();
      break;
    case 'flag':
      limb(ctx, 0, 4, 0, -30, 1.4, '#8a5a3c', 1);
      // Flagge Thailands (rot-weiß-blau-weiß-rot)
      ctx.save(); ctx.translate(0, -30);
      ctx.beginPath(); rr(ctx, 0, 0, 18, 12, 0.5); ctx.save(); ctx.clip();
      const bands = [['#d32f3a', 2], ['#fafaf6', 2], ['#2d3e8e', 4], ['#fafaf6', 2], ['#d32f3a', 2]];
      let yy = 0;
      for (const [bc, h] of bands) { ctx.fillStyle = bc; ctx.fillRect(0, yy, 18, h); yy += h; }
      ctx.restore();
      ctx.beginPath(); rr(ctx, 0, 0, 18, 12, 0.5); fs(ctx, null, 1.3);
      ctx.restore();
      break;
    case 'signalFlag':
      // grüne Signalflagge des Fahrdienstleiters
      if (armAngle > -1.5) ctx.rotate(0.35);
      limb(ctx, 0, 6, 0, -28, 1.6, '#8a5a3c', 1);
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.quadraticCurveTo(10, -31, 20, -27); ctx.lineTo(20, -13); ctx.quadraticCurveTo(10, -17, 0, -14); ctx.closePath();
      fs(ctx, col, 1.6);
      break;
    case 'skewer':
      ctx.rotate(-0.5);
      limb(ctx, 0, 2, 0, -24, 1, '#d9b56a', 0.8);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); rr(ctx, -3.6, -22 + i * 6, 7.2, 5.4, 2); fs(ctx, '#9a5a32', 1.3); }
      break;
    default:
  }
  ctx.restore();
  void armAngle;
}

/** Zeichnet nur den Kopf (für Fahrgäste im Zugfenster). */
export function drawHeadOnly(ctx, av, x, y, scale, opts = {}) {
  const { m } = av;
  const spr = av.front;
  const topU = m.top - 30;
  const botU = m.shoulderY + (opts.withShoulders ? 12 : 4);
  const sy = (topU - av.sprTop) * av.unitPx;
  const sh = (botU - topU) * av.unitPx;
  ctx.drawImage(spr, 0, sy, spr.width, sh,
    x - av.ox * scale, y + (topU - botU) * scale, spr.width / av.unitPx * scale, (botU - topU) * scale);
  if (opts.wave) {
    // winkender Arm
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const a = -2.4 - Math.sin(opts.waveT * 11) * 0.45;
    drawArm(ctx, m.torsoW * 0.45, -2, a, m.armLen * 0.9, SLEEVES[av.spec.top] ?? 0.4, av.spec.topColor, av.skin, av.spec);
    ctx.restore();
  }
}
