// Fahrzeuge für den Raid: Zug (je Land), Bus, Tuk-Tuk, Saleng und Motorrad.
// Ein Fahrzeug besteht aus Einheiten (Lok + Waggons, mehrere Busse, Kolonne aus Tuk-Tuks …).
// Jede Einheit hat Sitzplätze für Fahrgäste und ggf. einen Fahrer (die erste Einheit fährt der Raidleader).
// Gezeichnet wird von hinten nach vorne: Rückteile → Fahrgäste (Callback) → Vorderteile.
// Alle Maße in logischen Pixeln, Front der Einheit = x (fährt nach links).
import { OUTLINE, shade, rgba, rr, fs, cel, circle, UI_FONT } from './gfx.js';
import { RAIL, ROAD, CATENARY_Y, PLATFORM_Y } from './countries.js';

export const PASSENGER_SCALE = 1.2;
export const LEADER_SCALE = 1.42;
const SMALL_SCALE = 1.0; // Fahrgäste auf Tuk-Tuk, Saleng und Motorrad

export const LOCO = { len: 300, top: RAIL - 150, belt: RAIL - 80, bot: RAIL - 34, win: { x: 36, y: RAIL - 136, w: 64, h: 52 }, stack: 196 };
export const WAGON = { len: 168, gap: 12, rim: RAIL - 70, bot: RAIL - 24 };

// ------------------------------------------------------------------------------------------
// Gemeinsame Teile
// ------------------------------------------------------------------------------------------
function railWheel(ctx, x, y, r, rot) {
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

function tyre(ctx, x, y, r, rot, rim = '#b9bec6') {
  ctx.beginPath(); circle(ctx, x, y, r); fs(ctx, '#26272c', 2.2);
  ctx.beginPath(); circle(ctx, x, y, r * 0.58); fs(ctx, rim, 1.6);
  ctx.strokeStyle = shade(rim, -0.35); ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rot + (i * Math.PI * 2) / 5;
    ctx.moveTo(x + Math.cos(a) * r * 0.18, y + Math.sin(a) * r * 0.18);
    ctx.lineTo(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52);
  }
  ctx.stroke();
  ctx.beginPath(); circle(ctx, x, y, r * 0.16); fs(ctx, '#5a5e66', 1.2);
}

function headlightGlow(ctx, hx, hy, r = 46, a = 0.9) {
  const g = ctx.createRadialGradient(hx, hy, 2, hx, hy, r);
  g.addColorStop(0, `rgba(255,248,200,${a})`);
  g.addColorStop(1, 'rgba(255,236,150,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); circle(ctx, hx, hy, r); ctx.fill();
}

// ------------------------------------------------------------------------------------------
// Zug
// ------------------------------------------------------------------------------------------
const TRAIN_STYLES = {
  TH: { body: '#f3e6c4', belt: '#c8352e', stripe: '#f2b33d', top: '#c8352e', roof: '#8d9098', number: '4019', diesel: true, emblem: 'th', wagon: '#c8352e', wagonRim: '#f3e6c4', label: '#5a1f1f' },
  DE: { body: '#d0302a', belt: '#e9e9e6', stripe: '#bfc3c7', top: '#d0302a', roof: '#7b8087', number: '120 205', diesel: false, emblem: null, wagon: '#cfd3d6', wagonRim: '#d0302a', label: '#2b2f36' },
  AT: { body: '#c42b2b', belt: '#3a3d44', stripe: '#f4f4f0', top: '#c42b2b', roof: '#7b8087', number: '1144 117', diesel: false, emblem: null, wagon: '#b52a2a', wagonRim: '#f4f4f0', label: '#ffffff' },
  CH: { body: '#d52b1e', belt: '#d52b1e', stripe: '#f4f4f0', top: '#d52b1e', roof: '#7b8087', number: '460 042', diesel: false, emblem: 'ch', wagon: '#2f6e4f', wagonRim: '#efe7cf', label: '#ffffff' },
};

function pantograph(ctx, x, roofY, lift = 1) {
  const baseX = x;
  const headY = CATENARY_Y + 2 + (1 - lift) * 30;
  const kneeX = baseX + 34;
  const kneeY = (roofY + headY) / 2 + 4;
  ctx.beginPath(); rr(ctx, baseX - 20, roofY - 6, 44, 7, 2); fs(ctx, '#5b5f68', 1.6);
  ctx.beginPath(); ctx.moveTo(baseX - 12, roofY - 5); ctx.lineTo(kneeX, kneeY); ctx.lineTo(baseX + 4, headY);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#a7adb5'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); rr(ctx, baseX - 22, headY - 3, 52, 5, 2); fs(ctx, '#3a3d44', 1.4);
}

/** Lok (Front links). Fahrer (Raidleader) über den Callback im Seitenfenster. */
export function drawLoco(ctx, x, { country = 'TH', rot = 0, driver = null, headlight = 1 } = {}) {
  const L = LOCO;
  const st = TRAIN_STYLES[country] || TRAIN_STYLES.TH;
  const len = L.len;
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath(); rr(ctx, 6, L.bot - 2, len - 12, 12, 3); fs(ctx, '#45474f', 2.2);
  ctx.beginPath(); rr(ctx, 110, L.bot + 8, 80, 16, 6); fs(ctx, '#5b5e68', 2);
  for (const bx of [-6, len - 2]) { ctx.beginPath(); rr(ctx, bx, L.bot, 10, 10, 2); fs(ctx, '#2f3038', 1.8); }
  ctx.beginPath(); ctx.moveTo(2, L.bot + 10); ctx.lineTo(30, L.bot + 10); ctx.lineTo(16, RAIL - 3); ctx.lineTo(-8, RAIL - 3); ctx.closePath(); fs(ctx, st.diesel ? st.stripe : '#3a3d44', 2);
  for (const cxw of [62, 238]) {
    ctx.beginPath(); rr(ctx, cxw - 44, RAIL - 30, 88, 12, 4); fs(ctx, '#3b3d45', 2);
    for (const dx of [-24, 24]) railWheel(ctx, cxw + dx, RAIL - 15, 15, -rot);
  }
  if (!st.diesel) pantograph(ctx, 210, L.top - 4);
  const body = () => {
    ctx.beginPath();
    if (st.diesel) {
      ctx.moveTo(14, L.bot); ctx.lineTo(3, L.bot - 22); ctx.lineTo(3, L.top + 34);
      ctx.quadraticCurveTo(5, L.top + 4, 26, L.top);
    } else {
      // E-Lok: schräg zulaufende Front
      ctx.moveTo(10, L.bot); ctx.lineTo(2, L.bot - 30); ctx.lineTo(4, L.top + 56);
      ctx.lineTo(20, L.top + 6); ctx.quadraticCurveTo(24, L.top, 34, L.top);
    }
    ctx.lineTo(len - 10, L.top);
    ctx.quadraticCurveTo(len - 3, L.top, len - 3, L.top + 8); ctx.lineTo(len - 3, L.bot); ctx.closePath();
  };
  body(); ctx.fillStyle = st.body; ctx.fill();
  ctx.save(); body(); ctx.clip();
  ctx.fillStyle = st.belt; ctx.fillRect(0, L.belt, len, L.bot - L.belt);
  ctx.fillStyle = st.stripe; ctx.fillRect(0, L.belt - 5, len, 5);
  ctx.fillStyle = st.top; ctx.fillRect(0, L.top + 3, len, 5);
  if (country === 'AT') { ctx.fillStyle = '#3a3d44'; ctx.fillRect(0, L.top + 8, 34, 46); }
  ctx.fillStyle = 'rgba(40,10,20,0.18)'; ctx.fillRect(0, L.bot - 10, len, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(len * 0.8, L.top, len * 0.2, L.bot - L.top);
  ctx.restore();
  body(); fs(ctx, null, 2.6);
  ctx.beginPath(); rr(ctx, 30, L.top - 8, len - 44, 11, 4); fs(ctx, st.roof, 2.2);
  if (st.diesel) {
    ctx.beginPath(); rr(ctx, L.stack - 9, L.top - 20, 18, 14, 3); fs(ctx, '#3a3b42', 2);
    ctx.beginPath(); rr(ctx, 120, L.top - 13, 40, 7, 3); rr(ctx, 230, L.top - 13, 40, 7, 3); fs(ctx, '#6b6e77', 1.6);
  } else {
    ctx.beginPath(); rr(ctx, 90, L.top - 14, 60, 8, 3); fs(ctx, '#6b6e77', 1.6);
  }
  // Frontscheibe
  if (st.diesel) { ctx.beginPath(); ctx.moveTo(8, L.top + 18); ctx.quadraticCurveTo(12, L.top + 9, 24, L.top + 8); ctx.lineTo(30, L.top + 8); ctx.lineTo(30, L.top + 52); ctx.lineTo(7, L.top + 52); ctx.closePath(); fs(ctx, '#3a3341', 2.2); }
  else { ctx.beginPath(); ctx.moveTo(20, L.top + 12); ctx.lineTo(32, L.top + 10); ctx.lineTo(32, L.top + 52); ctx.lineTo(7, L.top + 52); ctx.closePath(); fs(ctx, '#3a3341', 2.2); }
  const w = L.win;
  ctx.beginPath(); rr(ctx, w.x, w.y, w.w, w.h, 5); fs(ctx, '#3a3341', 2.4);
  ctx.beginPath(); rr(ctx, 108, L.top + 12, 26, L.bot - L.top - 16, 3); fs(ctx, null, 1.8);
  ctx.beginPath(); rr(ctx, 112, L.top + 18, 18, 20, 2); fs(ctx, '#3a3341', 1.6);
  if (st.diesel) {
    for (let gx = 150; gx < len - 20; gx += 72) {
      ctx.beginPath(); rr(ctx, gx, L.top + 14, 56, 28, 3); fs(ctx, shade(st.body, -0.08), 1.8);
      ctx.strokeStyle = 'rgba(60,40,40,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); for (let sx = gx + 6; sx < gx + 54; sx += 6) { ctx.moveTo(sx, L.top + 18); ctx.lineTo(sx, L.top + 38); } ctx.stroke();
    }
  } else {
    // Seitenfenster und Lüftungsgitter der E-Lok
    for (const gx of [152, 196, 240]) { ctx.beginPath(); rr(ctx, gx, L.top + 14, 34, 24, 3); fs(ctx, shade(st.body, -0.12), 1.6); ctx.strokeStyle = rgba('#200808', 0.45); ctx.lineWidth = 1.4; ctx.beginPath(); for (let yy = L.top + 18; yy < L.top + 36; yy += 4) { ctx.moveTo(gx + 3, yy); ctx.lineTo(gx + 31, yy); } ctx.stroke(); }
  }
  // Beschriftung + Emblem
  ctx.fillStyle = st.diesel ? st.body : country === 'DE' ? '#2b2f36' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = `800 ${st.number.length > 5 ? 16 : 20}px ${UI_FONT}`;
  ctx.fillText(st.number, 252, L.belt + 30);
  if (st.emblem === 'th') {
    ctx.beginPath(); circle(ctx, 140, L.belt + 23, 11); fs(ctx, st.stripe, 1.8);
    ctx.beginPath(); circle(ctx, 140, L.belt + 23, 4); fs(ctx, st.belt, 1.2);
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(140 + d * 9, L.belt + 20); ctx.quadraticCurveTo(140 + d * 22, L.belt + 12, 140 + d * 28, L.belt + 17); ctx.quadraticCurveTo(140 + d * 20, L.belt + 24, 140 + d * 9, L.belt + 26); fs(ctx, st.stripe, 1.4); }
  } else if (st.emblem === 'ch') {
    ctx.beginPath(); rr(ctx, 168, L.belt + 6, 30, 30, 3); fs(ctx, '#d52b1e', 1.8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(179, L.belt + 11, 8, 20); ctx.fillRect(173, L.belt + 17, 20, 8);
  }
  ctx.beginPath(); rr(ctx, -2, L.top + 4 + (st.diesel ? 0 : 50), 8, 10, 2); rr(ctx, -2, L.bot - 20, 7, 9, 2); fs(ctx, '#fff6c8', 1.8);
  ctx.restore();
  if (headlight > 0) headlightGlow(ctx, x - 2, st.diesel ? L.top + 9 : L.bot - 16, 46, 0.9 * headlight);
  if (driver) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 300, 0, len + 600, w.y + w.h - 1); ctx.clip();
    driver(ctx);
    ctx.restore();
    ctx.beginPath(); rr(ctx, x + w.x - 5, w.y + w.h - 5, w.w + 10, 8, 3); fs(ctx, st.body, 2);
  }
}

/** Offener Waggon. seat(ctx) zeichnet den Fahrgast zwischen Rück- und Seitenwand. */
export function drawWagon(ctx, x, { country = 'TH', rot = 0, idx = 0, seat = null } = {}) {
  const st = TRAIN_STYLES[country] || TRAIN_STYLES.TH;
  const Wg = WAGON;
  const len = Wg.len;
  ctx.beginPath(); rr(ctx, x - Wg.gap - 2, Wg.bot - 6, Wg.gap + 4, 5, 2); fs(ctx, '#2f3038', 1.6);
  ctx.beginPath(); rr(ctx, x + 6, Wg.bot - 2, len - 12, 9, 2); fs(ctx, '#45474f', 2);
  for (const wx of [32, len - 32]) railWheel(ctx, x + wx, RAIL - 12, 12, -rot);
  ctx.beginPath(); rr(ctx, x + 6, Wg.rim - 8, len - 12, 14, 3); fs(ctx, shade(st.wagon, -0.35), 2);
  if (seat) seat(ctx);
  ctx.beginPath(); rr(ctx, x + 2, Wg.rim, len - 4, Wg.bot - Wg.rim, 5);
  cel(ctx, st.wagon, { shadeX: x + len * 0.78, bounds: [x, Wg.rim, len, 60] });
  ctx.fillStyle = st.wagonRim; ctx.fillRect(x + 4, Wg.rim + 3, len - 8, 6);
  ctx.strokeStyle = rgba(shade(st.wagon, -0.6), 0.45); ctx.lineWidth = 2;
  ctx.beginPath(); for (let rx = x + 24; rx < x + len - 10; rx += 24) { ctx.moveTo(rx, Wg.rim + 11); ctx.lineTo(rx, Wg.bot - 3); } ctx.stroke();
  ctx.beginPath(); rr(ctx, x + 2, Wg.rim, len - 4, Wg.bot - Wg.rim, 5); fs(ctx, null, 2.4);
  ctx.beginPath(); rr(ctx, x + len / 2 - 26, Wg.rim + 16, 52, 16, 3); fs(ctx, country === 'TH' ? st.wagonRim : '#f6f3ea', 1.6);
  ctx.fillStyle = country === 'TH' ? st.label : '#2b2f36';
  ctx.font = `700 11px ${UI_FONT}`; ctx.textAlign = 'center';
  ctx.fillText(String(101 + idx), x + len / 2, Wg.rim + 28);
}

// ------------------------------------------------------------------------------------------
// Bus
// ------------------------------------------------------------------------------------------
const BUS = { len: 520, gap: 44, top: ROAD.y - 158, bot: ROAD.y - 18, winTop: ROAD.y - 140, winBot: ROAD.y - 76, wheelR: 23, seats: [176, 248, 320, 392, 464] };
const BUS_STYLES = {
  DE: { body: '#efe7cf', stripe: '#c8352e', skirt: '#5a5f66', roof: '#e2dac2' },
  AT: { body: '#c8352e', stripe: '#f4f4f0', skirt: '#3a3d44', roof: '#b02e26' },
  CH: { body: '#f4c81c', stripe: '#f4f4f0', skirt: '#3a3d44', roof: '#e5b80f' },
  TH: { body: '#f1e6cc', stripe: '#c63a2f', skirt: '#c63a2f', roof: '#e8dcc0' },
};

function drawBus(ctx, x, { country = 'DE', rot = 0, seat = null, driver = null, idx = 0, nSeats = 0 } = {}) {
  const st = BUS_STYLES[country] || BUS_STYLES.DE;
  const B = BUS;
  const len = B.len;
  ctx.save();
  ctx.translate(x, 0);
  // Innenraum (hinter den Fahrgästen)
  ctx.beginPath(); rr(ctx, 8, B.winTop - 4, len - 20, B.winBot - B.winTop + 20, 4); ctx.fillStyle = '#3c3a46'; ctx.fill();
  ctx.fillStyle = '#4b4856'; ctx.fillRect(8, B.winBot - 6, len - 20, 8);
  ctx.restore();
  if (driver) driver(ctx);
  for (let i = 0; i < nSeats; i++) seat?.(ctx, i);
  ctx.save();
  ctx.translate(x, 0);
  // Karosserie mit Fensteröffnungen
  const outer = () => { rr(ctx, 0, B.top, len, B.bot - B.top, 16); };
  const windows = () => {
    rr(ctx, 12, B.winTop, 66, B.winBot - B.winTop + 22, 8); // Frontscheibe
    for (const sx of B.seats) rr(ctx, sx - 32, B.winTop, 64, B.winBot - B.winTop, 5);
  };
  ctx.beginPath(); outer(); windows();
  ctx.fillStyle = st.body; ctx.fill('evenodd');
  ctx.save(); ctx.beginPath(); outer(); windows(); ctx.clip('evenodd');
  ctx.fillStyle = st.stripe; ctx.fillRect(0, B.winBot + 10, len, 12);
  ctx.fillStyle = st.skirt; ctx.fillRect(0, B.bot - 22, len, 22);
  ctx.fillStyle = st.roof; ctx.fillRect(0, B.top, len, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(len * 0.82, B.top, len * 0.2, B.bot - B.top);
  ctx.restore();
  ctx.beginPath(); outer(); windows(); ctx.lineWidth = 2.6; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
  // Glanz auf den Scheiben (dezent)
  ctx.fillStyle = 'rgba(220,240,255,0.16)';
  ctx.beginPath(); ctx.moveTo(14, B.winTop + 2); ctx.lineTo(44, B.winTop + 2); ctx.lineTo(20, B.winBot + 18); ctx.lineTo(14, B.winBot + 18); ctx.closePath(); ctx.fill();
  // Tür
  ctx.beginPath(); rr(ctx, 92, B.winTop, 46, B.bot - B.winTop - 4, 4); fs(ctx, 'rgba(70,90,110,0.85)', 2.2);
  ctx.beginPath(); ctx.moveTo(115, B.winTop); ctx.lineTo(115, B.bot - 4); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  // Zielanzeige
  ctx.beginPath(); rr(ctx, 14, B.top + 4, 120, 14, 3); fs(ctx, '#1d1d22', 1.6);
  ctx.fillStyle = '#ffb02e'; ctx.font = `800 11px ${UI_FONT}`; ctx.textAlign = 'center';
  ctx.fillText(idx === 0 ? 'RAID TRAIN' : `RAID ${idx + 1}`, 74, B.top + 15);
  // Lichter, Spiegel, Stoßfänger
  ctx.beginPath(); rr(ctx, -3, B.bot - 34, 10, 10, 3); fs(ctx, '#fff6c8', 1.6);
  ctx.beginPath(); rr(ctx, len - 6, B.bot - 34, 8, 12, 3); fs(ctx, '#e0453a', 1.6);
  ctx.beginPath(); ctx.moveTo(4, B.winTop + 6); ctx.quadraticCurveTo(-12, B.winTop + 4, -14, B.winTop + 20); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); rr(ctx, -20, B.winTop + 18, 10, 18, 3); fs(ctx, '#3a3d44', 1.6);
  // Räder mit Radkästen
  for (const wx of [78, len - 92]) {
    ctx.beginPath(); ctx.arc(wx, ROAD.y - B.wheelR, B.wheelR + 6, Math.PI, 0); ctx.closePath(); fs(ctx, '#2b2d33', 2);
    tyre(ctx, wx, ROAD.y - B.wheelR, B.wheelR, -rot);
  }
  ctx.restore();
  headlightGlow(ctx, x - 2, B.bot - 29, 40, 0.7);
}

// ------------------------------------------------------------------------------------------
// Tuk-Tuk
// ------------------------------------------------------------------------------------------
const TUK = { len: 262, gap: 30, roof: ROAD.y - 194, seatY: ROAD.y - 44, wheelR: 17, seats: [158, 218], driverX: 62 };
const TUK_COLORS = [['#2f7fc4', '#f2c230'], ['#1f9e6a', '#f2c230'], ['#d23f6f', '#2f3a8c'], ['#e0a020', '#2f7d3a']];

function drawTukTuk(ctx, x, { rot = 0, seat = null, driver = null, idx = 0, nSeats = 0 } = {}) {
  const [col, roofCol] = TUK_COLORS[idx % TUK_COLORS.length];
  const T = TUK;
  const len = T.len;
  const y0 = ROAD.y;
  ctx.save(); ctx.translate(x, 0);
  // Rückenlehne der Passagierbank
  ctx.beginPath(); rr(ctx, len - 26, T.seatY - 60, 20, 66, 6); fs(ctx, shade(col, -0.3), 2);
  ctx.beginPath(); rr(ctx, 110, T.seatY - 2, len - 120, 12, 4); fs(ctx, '#3a3641', 1.8);
  // Dachstangen hinten
  ctx.beginPath(); rr(ctx, 112, T.roof, 5, T.seatY - T.roof, 1); rr(ctx, len - 10, T.roof, 5, T.seatY - T.roof + 4, 1); fs(ctx, '#c9ccd2', 1.4);
  ctx.restore();
  if (driver) driver(ctx);
  for (let i = 0; i < nSeats; i++) seat?.(ctx, i);
  ctx.save(); ctx.translate(x, 0);
  // Fahrerkabine: Front mit Windschutz
  ctx.beginPath(); ctx.moveTo(6, y0 - 22); ctx.lineTo(0, y0 - 70); ctx.quadraticCurveTo(4, y0 - 86, 22, y0 - 88); ctx.lineTo(96, y0 - 70); ctx.lineTo(100, y0 - 22); ctx.closePath();
  cel(ctx, col, { shadeX: 70, bounds: [0, y0 - 100, 110, 90] });
  ctx.beginPath(); ctx.moveTo(4, y0 - 92); ctx.lineTo(10, T.roof + 14); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#c9ccd2'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = 'rgba(200,230,245,0.35)'; ctx.beginPath(); ctx.moveTo(6, y0 - 90); ctx.lineTo(12, T.roof + 16); ctx.lineTo(26, T.roof + 16); ctx.lineTo(24, y0 - 90); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
  // Passagierteil: Seitenwand vor den Fahrgästen
  ctx.beginPath(); ctx.moveTo(96, y0 - 22); ctx.lineTo(100, T.seatY + 2); ctx.quadraticCurveTo(110, T.seatY - 14, 128, T.seatY - 14); ctx.lineTo(len - 4, T.seatY - 14); ctx.lineTo(len - 2, y0 - 22); ctx.closePath();
  cel(ctx, col, { shadeX: len * 0.8, bounds: [96, T.seatY - 20, len, 60] });
  ctx.fillStyle = roofCol; ctx.fillRect(130, T.seatY - 4, len - 136, 5);
  ctx.beginPath(); rr(ctx, 4, y0 - 26, len - 6, 8, 3); fs(ctx, '#c9ccd2', 1.8);
  // Lenker und Scheinwerfer
  ctx.beginPath(); circle(ctx, 4, y0 - 54, 8); fs(ctx, '#fff6c8', 1.8);
  // Dach mit Fransen
  ctx.beginPath(); ctx.moveTo(0, T.roof + 14); ctx.quadraticCurveTo(4, T.roof - 2, 26, T.roof - 2); ctx.lineTo(len - 6, T.roof - 2); ctx.quadraticCurveTo(len + 4, T.roof, len + 2, T.roof + 14); ctx.closePath();
  cel(ctx, roofCol, { shadeX: len * 0.8, bounds: [0, T.roof - 6, len + 6, 24] });
  ctx.fillStyle = shade(roofCol, -0.2);
  for (let fx = 8; fx < len; fx += 12) { ctx.beginPath(); ctx.moveTo(fx, T.roof + 14); ctx.lineTo(fx + 6, T.roof + 22); ctx.lineTo(fx + 12, T.roof + 14); ctx.closePath(); ctx.fill(); }
  // Räder (vorne eins, hinten eins sichtbar)
  for (const wx of [30, len - 46]) tyre(ctx, wx, y0 - T.wheelR, T.wheelR, -rot, '#c9ccd2');
  ctx.restore();
  headlightGlow(ctx, x + 2, ROAD.y - 54, 34, 0.7);
}

// ------------------------------------------------------------------------------------------
// Saleng (Motorrad mit seitlichem Lastenwagen; der Wagen steht vorne im Bild)
// ------------------------------------------------------------------------------------------
const SAL = { len: 290, gap: 30, deckY: ROAD.y - 40, seats: [164, 232], driverX: 64, seatY: ROAD.y - 70 };

function drawSaleng(ctx, x, { rot = 0, seat = null, driver = null, idx = 0, nSeats = 0 } = {}) {
  const y0 = ROAD.y;
  const bikeCol = ['#c4392e', '#2f3a8c', '#1f7a4a'][idx % 3];
  const S = SAL;
  ctx.save(); ctx.translate(x, 0);
  // Motorrad (hinten im Bild)
  tyre(ctx, 26, y0 - 18, 18, -rot);
  tyre(ctx, 128, y0 - 18, 18, -rot);
  ctx.beginPath(); ctx.moveTo(26, y0 - 18); ctx.lineTo(40, y0 - 76); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#b9bec6'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, y0 - 70); ctx.quadraticCurveTo(70, y0 - 40, 130, y0 - 46); ctx.lineTo(140, y0 - 64); ctx.lineTo(60, y0 - 72); ctx.closePath(); cel(ctx, bikeCol, { shadeX: 110, bounds: [20, y0 - 80, 140, 50] });
  ctx.beginPath(); rr(ctx, 56, S.seatY - 6, 70, 10, 4); fs(ctx, '#2a2a30', 1.8);
  ctx.beginPath(); ctx.moveTo(40, y0 - 80); ctx.lineTo(30, y0 - 96); ctx.lineTo(48, y0 - 98); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
  if (driver) driver(ctx);
  // Fahrgäste auf dem Wagen
  for (let i = 0; i < nSeats; i++) seat?.(ctx, i);
  ctx.save(); ctx.translate(x, 0);
  // Lastenwagen vorne: Ladefläche, Gitterwand, Rad
  ctx.beginPath(); rr(ctx, 96, S.deckY, S.len - 100, 12, 3); fs(ctx, '#7c838c', 2.2);
  ctx.beginPath(); rr(ctx, 100, S.deckY - 30, S.len - 108, 32, 3); ctx.fillStyle = 'rgba(70,85,100,0.25)'; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(100, S.deckY - 30); ctx.lineTo(S.len - 8, S.deckY - 30); ctx.moveTo(100, S.deckY - 15); ctx.lineTo(S.len - 8, S.deckY - 15); ctx.stroke();
  ctx.strokeStyle = '#4a5a6a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); for (let gx = 104; gx < S.len - 6; gx += 14) { ctx.moveTo(gx, S.deckY - 30); ctx.lineTo(gx, S.deckY); } ctx.stroke();
  ctx.beginPath(); rr(ctx, 98, S.deckY - 34, S.len - 104, 6, 2); fs(ctx, '#3f7ab0', 1.8);
  ctx.beginPath(); rr(ctx, 98, S.deckY - 34, 6, 46, 2); rr(ctx, S.len - 12, S.deckY - 34, 6, 46, 2); fs(ctx, '#3f7ab0', 1.6);
  tyre(ctx, S.len - 60, y0 - 16, 16, -rot, '#9aa1aa');
  ctx.beginPath(); circle(ctx, 34, y0 - 84, 7); fs(ctx, '#fff6c8', 1.6);
  ctx.restore();
  headlightGlow(ctx, x + 34, ROAD.y - 84, 30, 0.6);
}

// ------------------------------------------------------------------------------------------
// Motorrad (sportlicher Underbone-Roller, 110 ccm, ohne Markenlogo)
// ------------------------------------------------------------------------------------------
const MOTO_COLORS = [['#c4392e', '#2a2a30'], ['#2f5fae', '#f4f4f0'], ['#2a2a30', '#d9483b'], ['#f4f4f0', '#2f5fae'], ['#1f8a5a', '#2a2a30']];
const MOTO = { gap: 34, seatY: ROAD.y - 58, wheelR: 22 };

function drawMotorbike(ctx, x, { rot = 0, seat = null, driver = null, idx = 0, len = 200, nSeats = 2 } = {}) {
  const y0 = ROAD.y;
  const [col, trim] = MOTO_COLORS[idx % MOTO_COLORS.length];
  const fw = 28;
  const rw = len - 30;
  ctx.save(); ctx.translate(x, 0);
  // Hinterrad und Schwinge
  tyre(ctx, rw, y0 - MOTO.wheelR, MOTO.wheelR, -rot);
  ctx.beginPath(); ctx.moveTo(rw, y0 - MOTO.wheelR); ctx.lineTo(rw - 60, y0 - 34); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#5a5e66'; ctx.lineWidth = 3; ctx.stroke();
  // Sitzbank
  ctx.beginPath(); rr(ctx, 64, MOTO.seatY - 4, len - 72, 14, 7); fs(ctx, '#26262c', 2);
  ctx.restore();
  if (driver) driver(ctx);
  for (let i = 0; i < nSeats; i++) seat?.(ctx, i);
  ctx.save(); ctx.translate(x, 0);
  // Heckverkleidung
  ctx.beginPath(); ctx.moveTo(84, MOTO.seatY + 8); ctx.lineTo(len - 4, MOTO.seatY + 2); ctx.lineTo(len + 6, MOTO.seatY - 6); ctx.lineTo(len + 2, MOTO.seatY + 18); ctx.lineTo(rw - 30, y0 - 32); ctx.lineTo(96, y0 - 34); ctx.closePath();
  cel(ctx, col, { shadeX: len * 0.75, bounds: [80, MOTO.seatY - 10, len, 50] });
  ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(110, MOTO.seatY + 14); ctx.lineTo(len - 6, MOTO.seatY + 8); ctx.lineTo(len - 8, MOTO.seatY + 13); ctx.lineTo(112, MOTO.seatY + 19); ctx.closePath(); ctx.fill();
  ctx.beginPath(); rr(ctx, len - 2, MOTO.seatY + 2, 9, 7, 2); fs(ctx, '#e0453a', 1.4);
  // Motor und Auspuff
  ctx.beginPath(); rr(ctx, 74, y0 - 42, 46, 26, 6); fs(ctx, '#6b6e77', 2);
  ctx.beginPath(); rr(ctx, 100, y0 - 30, len - 120, 9, 4); fs(ctx, '#a7adb5', 1.8);
  // Fußraste-Unterzug (Underbone)
  ctx.beginPath(); ctx.moveTo(50, y0 - 58); ctx.quadraticCurveTo(60, y0 - 30, 92, y0 - 30); ctx.lineTo(96, y0 - 42); ctx.quadraticCurveTo(72, y0 - 44, 66, y0 - 66); ctx.closePath(); fs(ctx, trim, 2);
  // Front: Gabel, Verkleidung, Lenker, Scheinwerfer
  ctx.beginPath(); ctx.moveTo(fw, y0 - MOTO.wheelR); ctx.lineTo(48, y0 - 92); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#b9bec6'; ctx.lineWidth = 3.6; ctx.stroke();
  tyre(ctx, fw, y0 - MOTO.wheelR, MOTO.wheelR, -rot);
  ctx.beginPath(); ctx.arc(fw, y0 - MOTO.wheelR, MOTO.wheelR + 5, Math.PI * 1.1, Math.PI * 1.75); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(34, y0 - 76); ctx.quadraticCurveTo(38, y0 - 104, 62, y0 - 104); ctx.lineTo(74, y0 - 66); ctx.quadraticCurveTo(56, y0 - 54, 40, y0 - 58); ctx.closePath();
  cel(ctx, col, { shadeX: 60, bounds: [30, y0 - 110, 50, 60] });
  ctx.beginPath(); ctx.moveTo(44, y0 - 92); ctx.lineTo(60, y0 - 100); ctx.lineTo(66, y0 - 82); ctx.closePath(); ctx.fillStyle = trim; ctx.fill();
  ctx.beginPath(); ctx.moveTo(52, y0 - 104); ctx.lineTo(70, y0 - 112); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); rr(ctx, 30, y0 - 90, 10, 12, 4); fs(ctx, '#fff6c8', 1.6);
  ctx.restore();
  headlightGlow(ctx, x + 32, ROAD.y - 84, 30, 0.6);
}

// ------------------------------------------------------------------------------------------
// Fahrzeugbeschreibungen
// ------------------------------------------------------------------------------------------
const TRAIN_LABELS = { clock: ['Zug kommt in', 'Zug fährt ein!'], place: 'am Bahnsteig' };

/**
 * Kolonne: Die erste Einheit fährt der Raidleader (cap Fahrgastplätze), alle weiteren fährt ein
 * Zuschauer selbst – sein Fahrersitz ist dort der erste Sitzplatz (cap + 1 Plätze).
 */
function convoy(n, cap, make) {
  const count = n <= cap ? 1 : 1 + Math.ceil((n - cap) / (cap + 1));
  return Array.from({ length: count }, (_, i) => {
    const u = make(i);
    if (i === 0) return u;
    return { ...u, seats: [{ ...u.driver, scale: u.seats[0]?.scale, driverSeat: true }, ...u.seats], driver: null };
  });
}

/**
 * Liefert die Fahrzeugbeschreibung für Fahrzeug + Land.
 * layout(n) → { units: [{ x, len, gap, kind, seats: [{ dx, y, mode }], driver: { dx, y, mode, scale } | null }], seats: [{ unit, idx, dx, y, mode, x }], len }
 */
export function makeVehicle(id = 'train', country = 'TH') {
  const V = { id, country, ground: id === 'train' ? 'rail' : 'road', helmets: false, wire: false };
  if (id === 'train') {
    Object.assign(V, {
      labels: TRAIN_LABELS,
      wire: country !== 'TH',
      waitY: PLATFORM_Y + 2,
      waitFront: false,
      unitsFor: (n) => [
        { kind: 'loco', len: LOCO.len, gap: 0, seats: [], driver: { dx: LOCO.win.x + LOCO.win.w / 2 - 14, y: LOCO.win.y + LOCO.win.h - 6, mode: 'chin', scale: LEADER_SCALE, bob: 2.2 } },
        ...Array.from({ length: Math.max(n, 2) }, () => ({ kind: 'wagon', len: WAGON.len, gap: WAGON.gap, seats: [{ dx: WAGON.len / 2, y: WAGON.rim - 8, mode: 'shoulder' }] })),
      ],
      draw: (ctx, x, u, o) => (u.kind === 'loco'
        ? drawLoco(ctx, x, { country, rot: o.rot * (13 / 15), driver: o.driver })
        : drawWagon(ctx, x, { country, rot: o.rot, idx: u.index - 1, seat: o.seat ? (c) => o.seat(c, 0) : null })),
      exhaust: (u) => (country === 'TH' && u.kind === 'loco' ? { dx: LOCO.stack, y: LOCO.top - 20, kind: 'diesel' } : null),
      bannerTop: LOCO.top,
      sound: { arrive: (au) => au.horn(true, 1.8), stop: (au) => au.hiss(), board: (au) => au.whistle(), depart: (au) => { au.hiss(0.05); au.departureWhistle?.(); }, rails: true },
      jumpInside: true,
    });
    return V;
  }
  const roadSound = (kind) => ({ arrive: (au) => au.honk?.(kind, true), stop: (au) => (kind === 'bus' ? au.hiss(0.05) : null), board: () => {}, depart: (au) => au.honk?.(kind, false), rails: false });
  Object.assign(V, { waitY: ROAD.wait, waitFront: true, jumpInside: false });
  if (id === 'bus') {
    Object.assign(V, {
      labels: { clock: ['Bus kommt in', 'Bus fährt ein!'], place: 'an der Haltestelle' },
      unitsFor: (n) => convoy(n, BUS.seats.length, (i) => ({
        kind: 'bus', len: BUS.len, gap: i ? BUS.gap : 0,
        seats: BUS.seats.map((dx) => ({ dx, y: BUS.winBot + 6, mode: 'shoulder' })),
        driver: { dx: 46, y: BUS.winBot + 14, mode: 'chin', scale: i ? PASSENGER_SCALE : 1.3, clip: BUS.winBot + 21 },
      })),
      draw: (ctx, x, u, o) => drawBus(ctx, x, { country, rot: o.rot, seat: o.seat, driver: o.driver, idx: u.index, nSeats: u.seats.length }),
      exhaust: (u) => ({ dx: u.len + 2, y: BUS.bot - 8, kind: 'small' }),
      bannerTop: BUS.top,
      sound: roadSound('bus'),
    });
  } else if (id === 'tuktuk') {
    Object.assign(V, {
      labels: { clock: ['Tuk-Tuk kommt in', 'Tuk-Tuks sind da!'], place: 'am Straßenrand' },
      unitsFor: (n) => convoy(n, TUK.seats.length, (i) => ({
        kind: 'tuktuk', len: TUK.len, gap: i ? TUK.gap : 0,
        seats: TUK.seats.map((dx) => ({ dx, y: TUK.seatY, mode: 'hip', scale: SMALL_SCALE })),
        driver: { dx: TUK.driverX, y: TUK.seatY - 6, mode: 'hip', scale: i ? SMALL_SCALE : 1.2 },
      })),
      draw: (ctx, x, u, o) => drawTukTuk(ctx, x, { rot: o.rot, seat: o.seat, driver: o.driver, idx: u.index, nSeats: u.seats.length }),
      exhaust: (u) => ({ dx: u.len - 4, y: ROAD.y - 20, kind: 'small' }),
      bannerTop: TUK.roof,
      sound: roadSound('small'),
    });
  } else if (id === 'saleng') {
    Object.assign(V, {
      labels: { clock: ['Saleng kommt in', 'Saleng ist da!'], place: 'am Straßenrand' },
      unitsFor: (n) => convoy(n, SAL.seats.length, (i) => ({
        kind: 'saleng', len: SAL.len, gap: i ? SAL.gap : 0,
        seats: SAL.seats.map((dx) => ({ dx, y: SAL.deckY - 6, mode: 'hip', scale: SMALL_SCALE })),
        driver: { dx: SAL.driverX + 20, y: SAL.seatY - 4, mode: 'hip', scale: i ? SMALL_SCALE : 1.2 },
      })),
      draw: (ctx, x, u, o) => drawSaleng(ctx, x, { rot: o.rot, seat: o.seat, driver: o.driver, idx: u.index, nSeats: u.seats.length }),
      exhaust: (u) => ({ dx: 150, y: ROAD.y - 30, kind: 'small' }),
      bannerTop: SAL.seatY - 90,
      sound: roadSound('small'),
    });
  } else {
    // Motorrad: Raidleader fährt das erste, auf den übrigen fahren die Zuschauer selbst.
    // DE/AT/CH mit Helm und zu zweit, in Thailand landestypisch auch zu dritt.
    const th = country === 'TH';
    const per = th ? 3 : 2;
    const len = th ? 262 : 212;
    const pos = th ? [80, 136, 192] : [80, 142];
    Object.assign(V, {
      helmets: !th,
      labels: { clock: ['Motorräder kommen in', 'Motorräder sind da!'], place: 'am Straßenrand' },
      unitsFor: (n) => {
        const units = [{ kind: 'moto', len, gap: 0, seats: pos.slice(1).map((dx) => ({ dx, y: MOTO.seatY, mode: 'hip', scale: SMALL_SCALE })), driver: { dx: pos[0], y: MOTO.seatY, mode: 'hip', scale: 1.2 } }];
        let left = n - (per - 1);
        while (left > 0) {
          units.push({ kind: 'moto', len, gap: MOTO.gap, seats: pos.map((dx) => ({ dx, y: MOTO.seatY, mode: 'hip', scale: SMALL_SCALE })), driver: null });
          left -= per;
        }
        return units;
      },
      draw: (ctx, x, u, o) => drawMotorbike(ctx, x, { rot: o.rot, seat: o.seat, driver: o.driver, idx: u.index, len, nSeats: u.seats.length }),
      exhaust: (u) => ({ dx: u.len - 6, y: ROAD.y - 26, kind: 'tiny' }),
      bannerTop: MOTO.seatY - 110,
      sound: roadSound('small'),
    });
  }
  return V;
}

/** Berechnet Einheiten und Sitzplätze (relative x-Positionen ab der Fahrzeugfront). */
export function layoutVehicle(V, n) {
  const units = V.unitsFor(n);
  let x = 0;
  const seats = [];
  units.forEach((u, i) => {
    x += u.gap;
    u.x = x;
    u.index = i;
    u.seat0 = seats.length;
    u.seats.forEach((s, j) => seats.push({ ...s, unit: i, idx: j, x: x + s.dx }));
    x += u.len;
  });
  return { units, seats, len: x };
}

/** Helm (DE/AT/CH auf dem Motorrad) über den Kopf einer Figur. */
export function drawHelmet(ctx, av, x, feetY, scale, color) {
  const m = av.m;
  const cy = feetY + m.headCY * scale;
  const r = m.headR * m.headF * scale * 1.1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, cy + r * 0.05, r, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(x + r * 1.02, cy - r * 0.05, x + r * 0.96, cy - r * 0.02);
  ctx.lineTo(x - r * 0.96, cy - r * 0.02);
  ctx.quadraticCurveTo(x - r * 1.02, cy - r * 0.05, x - r, cy);
  ctx.closePath();
  ctx.save(); ctx.clip();
  ctx.fillStyle = color; ctx.fillRect(x - r * 1.2, cy - r * 1.2, r * 2.4, r * 1.6);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, cy - r * 0.6, r * 0.28, r * 0.14, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2.4; ctx.strokeStyle = OUTLINE; ctx.stroke();
  // Visierkante
  ctx.beginPath(); ctx.moveTo(x - r * 0.96, cy - r * 0.02); ctx.lineTo(x + r * 0.96, cy - r * 0.02);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = shade(color, -0.25); ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}
