// Einstellungsseite: Seitenleiste mit Bereichen, Einstellungen per REST (automatisch gespeichert),
// Live-Status per WebSocket.
const $ = (id) => document.getElementById(id);
const $$ = (sel) => [...document.querySelectorAll(sel)];
let settings = null;
let state = null;
let saveTimer = null;
let suppress = false;

// ---- Hilfen ---------------------------------------------------------------------------------
async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-RaidTrain': '1' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
function toast(msg, kind = '') {
  const t = $('toast');
  t.textContent = msg;
  t.className = `toast ${kind === true ? 'err' : kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), kind === true || kind === 'err' ? 6000 : 2600);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setStatus = (el, cls, text) => { el.className = `status ${cls}`; el.textContent = text; };
const setDot = (el, cls) => { el.className = `dot ${cls}`; };
function fmtAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `vor ${s} s`;
  if (s < 3600) return `vor ${Math.round(s / 60)} min`;
  return new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// ---- Navigation -----------------------------------------------------------------------------
const PAGES = $$('.page').map((p) => p.dataset.page);
function showPage() {
  const page = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'uebersicht';
  $$('.page').forEach((p) => p.classList.toggle('active', p.dataset.page === page));
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
  document.querySelector('.main').scrollTop = 0;
  if (page === 'test') fitPreview();
  if (page === 'protokoll') { const log = $('log'); log.scrollTop = log.scrollHeight; }
}
window.addEventListener('hashchange', showPage);

// ---- Formular <-> Einstellungen --------------------------------------------------------------
let testMode = 'capture';
function setTestMode(mode) {
  testMode = mode === 'direct' ? 'direct' : 'capture';
  $$('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === testMode));
  $('testWindow').classList.toggle('hidden', testMode !== 'capture');
}
const PRESETS = ['10', '15', '20', '30', '45', '60', '90', '120'];
let obsScenes = [];
let obsCurrentScene = '';
let obsSelected = new Set();

const setVal = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
function fillForm(s) {
  suppress = true;
  setVal('clientId', s.twitch.clientId);
  const w = String(s.capture.windowSeconds);
  $('windowPreset').value = PRESETS.includes(w) ? w : 'custom';
  $('windowSeconds').classList.toggle('hidden', PRESETS.includes(w));
  setVal('windowSeconds', s.capture.windowSeconds);
  $('ignoreBroadcaster').checked = s.capture.ignoreBroadcaster;
  $('ignoreKnownBots').checked = s.capture.ignoreKnownBots;
  setVal('ignoredUsers', s.capture.ignoredUsers.join('\n'));
  $('enabled').checked = s.animation.enabled;
  $('speed').value = s.animation.speed;
  $('minViewers').value = s.animation.minViewers;
  $('showLeaderName').checked = s.animation.showLeaderName;
  $('showParticipantNames').checked = s.animation.showParticipantNames;
  $('background').value = s.animation.background;
  setVal('stationNameEn', s.animation.stationNameEn);
  $('country').value = s.animation.country || 'TH';
  $('vehicle').value = s.animation.vehicle || 'train';
  syncVehicleOptions();
  $('audioEnabled').checked = s.audio.enabled;
  $('volume').value = s.audio.volume;
  $('announcement').checked = s.audio.announcement !== false;
  setVal('announcementText', s.audio.announcementText);
  $('obsUrl').value = `${location.origin}/overlay`;
  // Test-Raid-Werte (bleiben über Neustarts und Updates erhalten)
  setVal('testCount', s.test.count);
  setVal('testLeader', s.test.leaderName);
  setVal('testWindow', s.test.windowSeconds);
  setTestMode(s.test.mode);
  $$('#countSeg button').forEach((b) => b.classList.toggle('on', b.dataset.n === String(s.test.count)));
  setVal('obsHost', s.obs.host);
  setVal('obsPort', s.obs.port);
  $('obsPassword').placeholder = s.obs.hasPassword ? '••••••••  (gespeichert)' : 'kein Passwort';
  $('obsPwDesc').textContent = s.obs.hasPassword ? 'Gespeichert. Leer lassen, um es beizubehalten.' : 'Wird nur auf diesem Rechner gespeichert.';
  $$('input[name=obsMode]').forEach((r) => { r.checked = r.value === s.obs.mode; });
  setVal('obsSceneName', s.obs.sceneName);
  setVal('obsSourceName', s.obs.sourceName);
  obsSelected = new Set(s.obs.scenes || []);
  renderScenes();
  updateObsMode();
  updateLabels();
  suppress = false;
}

function readForm() {
  const preset = $('windowPreset').value;
  return {
    twitch: { clientId: $('clientId').value.trim() },
    capture: {
      windowSeconds: preset === 'custom' ? Number($('windowSeconds').value) : Number(preset),
      ignoreBroadcaster: $('ignoreBroadcaster').checked,
      ignoreKnownBots: $('ignoreKnownBots').checked,
      ignoredUsers: $('ignoredUsers').value.split(/[\s,;]+/).filter(Boolean),
    },
    animation: {
      enabled: $('enabled').checked,
      speed: Number($('speed').value),
      minViewers: Number($('minViewers').value),
      showLeaderName: $('showLeaderName').checked,
      showParticipantNames: $('showParticipantNames').checked,
      background: $('background').value,
      stationNameEn: $('stationNameEn').value,
      country: $('country').value,
      vehicle: $('vehicle').value,
    },
    audio: { enabled: $('audioEnabled').checked, volume: Number($('volume').value), announcement: $('announcement').checked, announcementText: $('announcementText').value },
    test: {
      count: Number($('testCount').value),
      leaderName: $('testLeader').value.trim(),
      mode: testMode,
      windowSeconds: Number($('testWindow').value),
    },
    obs: {
      host: $('obsHost').value.trim(),
      port: Number($('obsPort').value),
      ...($('obsPassword').value ? { password: $('obsPassword').value } : {}),
      mode: document.querySelector('input[name=obsMode]:checked')?.value || 'new',
      sceneName: $('obsSceneName').value.trim(),
      scenes: [...obsSelected],
      sourceName: $('obsSourceName').value.trim(),
    },
  };
}

// Tuk-Tuk und Saleng gibt es nur in Thailand
const TH_ONLY = ['tuktuk', 'saleng'];
function syncVehicleOptions() {
  const c = $('country').value;
  const thOk = c === 'TH' || c === 'random';
  for (const o of $('vehicle').options) if (TH_ONLY.includes(o.value)) o.disabled = !thOk;
  if (!thOk && TH_ONLY.includes($('vehicle').value)) $('vehicle').value = 'train';
  $('vehicleDesc').textContent = c === 'random' && TH_ONLY.includes($('vehicle').value)
    ? 'Tuk-Tuk und Saleng fahren nur in Thailand – bei Zufall wird dann Thailand gewählt.'
    : 'Womit die Raider abgeholt werden.';
}
$('country').addEventListener('change', () => { syncVehicleOptions(); updateSpeedInfo(); });
$('vehicle').addEventListener('change', () => { syncVehicleOptions(); updateSpeedInfo(); });

// Dauer eines Raids beim gewählten Tempo (gleiche Berechnung wie im Overlay)
let estimateRide = null;
import('/overlay/band.js').then((m) => { estimateRide = m.estimateRide; updateLabels(); }).catch(() => {});
const fmtDur = (sec) => { const s = Math.round(sec); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${s} s`; };
function updateSpeedInfo() {
  const el = $('speedInfo');
  if (!estimateRide || !el) return;
  const sp = Number($('speed').value) || 1;
  const win = $('windowPreset').value === 'custom' ? Number($('windowSeconds').value) : Number($('windowPreset').value);
  const vehicle = $('vehicle').value;
  const country = $('country').value;
  const parts = [10, 25, 100].map((n) => `<b>${fmtDur(estimateRide({ n, speed: sp, vehicle, country }))}</b> bei ${n}`);
  el.innerHTML = `Fahrt nach dem Countdown: ${parts.join(' · ')} Fahrgästen <span class="muted">(dazu ${win || 30} s Erfassungszeit)</span>`;
}

function updateLabels() {
  updateSpeedInfo();
  $('speedLabel').textContent = `${Number($('speed').value).toFixed(2)}×`;
  $('volumeLabel').textContent = `${Math.round(Number($('volume').value) * 100)} %`;
  $('windowSeconds').classList.toggle('hidden', $('windowPreset').value !== 'custom');
}

async function saveNow() {
  clearTimeout(saveTimer);
  settings = await api('PUT', '/api/settings', readForm());
  $('obsPassword').value = '';
}
function scheduleSave() {
  if (suppress) return;
  updateLabels();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await saveNow();
      toast('Gespeichert', 'ok');
    } catch (e) { toast(`Speichern fehlgeschlagen: ${e.message}`, 'err'); }
  }, 450);
}
const NO_AUTOSAVE = ['obsUrl', 'previewOn', 'obsPassword'];
$$('input, select, textarea').forEach((el) => {
  if (NO_AUTOSAVE.includes(el.id) || el.closest('#sceneList')) return;
  const ev = ['range', 'text', 'number'].includes(el.type) || el.tagName === 'TEXTAREA' ? 'input' : 'change';
  el.addEventListener(ev, scheduleSave);
});
$('obsPassword').addEventListener('change', scheduleSave);
$('windowPreset').addEventListener('change', () => {
  if ($('windowPreset').value !== 'custom') $('windowSeconds').value = $('windowPreset').value;
});

// ---- OBS: zwei Wege, Szenenliste untereinander ------------------------------------------------
function updateObsMode() {
  const mode = document.querySelector('input[name=obsMode]:checked')?.value || 'new';
  $('obs-new').classList.toggle('hidden', mode !== 'new');
  $('obs-existing').classList.toggle('hidden', mode !== 'existing');
  $('btn-obs-setup').textContent = mode === 'new' ? 'Szene samt Quelle anlegen' : 'Quelle zu Szenen hinzufügen';
}
function renderScenes() {
  const list = $('sceneList');
  // gemerkte Auswahl, auch wenn OBS gerade nicht verbunden ist
  const names = obsScenes.length ? obsScenes : [...obsSelected];
  if (!names.length) {
    list.innerHTML = '<div class="scene-empty">Erst oben „Verbindung testen“ – dann erscheinen hier deine OBS-Szenen.</div>';
  } else {
    list.innerHTML = names.map((n) => `<label><input type="checkbox" value="${esc(n)}" ${obsSelected.has(n) ? 'checked' : ''}>
      <span>${esc(n)}</span>${n === obsCurrentScene ? '<span class="current">Aktuell live</span>' : ''}</label>`).join('');
  }
  const k = obsSelected.size;
  $('scene-count').textContent = k ? `${k} ausgewählt` : '';
}
$('sceneList').addEventListener('change', (e) => {
  if (e.target.type !== 'checkbox') return;
  if (e.target.checked) obsSelected.add(e.target.value); else obsSelected.delete(e.target.value);
  renderScenes();
  scheduleSave();
});
$('scene-all').onclick = () => { obsScenes.forEach((n) => obsSelected.add(n)); renderScenes(); scheduleSave(); };
$('scene-none').onclick = () => { obsSelected.clear(); renderScenes(); scheduleSave(); };
$$('input[name=obsMode]').forEach((r) => r.addEventListener('change', updateObsMode));

function applyObsInfo(info) {
  if (!info) return;
  obsScenes = info.scenes || [];
  obsCurrentScene = info.currentScene || '';
  // Szenen, die es nicht mehr gibt, aus der Auswahl nehmen
  for (const n of [...obsSelected]) if (!obsScenes.includes(n)) obsSelected.delete(n);
  renderScenes();
}
$('btn-obs-test').onclick = async () => {
  const el = $('obs-test-status');
  el.textContent = 'Verbinde …';
  try {
    await saveNow();
    const r = await api('POST', '/api/obs/test');
    applyObsInfo(r.info);
    el.innerHTML = `<span class="status ok">Verbunden</span> – OBS ${esc(r.info.obsVersion)}, ${r.info.scenes.length} Szenen, ${r.info.canvas.width} × ${r.info.canvas.height}`;
  } catch (e) { el.innerHTML = `<span class="status err">Nicht verbunden</span> – ${esc(e.message)}`; }
};
$('btn-obs-setup').onclick = async () => {
  const box = $('obs-result');
  box.className = 'result';
  box.textContent = 'Richte OBS ein …';
  try {
    await saveNow();
    const r = await api('POST', '/api/obs/setup', {});
    applyObsInfo(r.info);
    box.className = 'result ok';
    box.textContent = `✓ ${r.steps.length ? r.steps.join(' · ') : 'War schon eingerichtet'} (${r.canvas.width} × ${r.canvas.height}, ganz oben)`;
  } catch (e) { box.className = 'result err'; box.textContent = e.message; }
};
$('btn-copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('obsUrl').value); } catch { $('obsUrl').select(); document.execCommand('copy'); }
  toast('Adresse kopiert', 'ok');
};

// ---- Status ---------------------------------------------------------------------------------
function tile(id, cls, text) {
  const t = $(id);
  t.className = `tile ${cls}`;
  t.querySelector('.tile-value').textContent = text;
}

function renderState() {
  if (!state) return;
  const tw = state.twitch;
  const es = state.eventsub;
  const connected = tw.status === 'connected';
  const name = tw.user?.displayName || tw.user?.login;

  // Twitch
  const acc = document.querySelector('.account');
  acc.classList.toggle('ok', connected);
  const tmap = {
    connected: ['ok', `Angemeldet als ${name}`, 'Raids und Chat werden erkannt. Die Anmeldung erneuert sich automatisch.'],
    pending: ['warn', 'Warte auf Twitch …', 'Bitte im Browser auf „Autorisieren“ klicken.'],
    expired: ['warn', 'Anmeldung abgelaufen', 'Bitte einmal neu anmelden.'],
    error: ['err', 'Fehler bei der Anmeldung', tw.error || ''],
    disconnected: ['', 'Nicht angemeldet', tw.error || 'Ein Klick genügt: Twitch öffnet sich, du klickst auf „Autorisieren“ – fertig. Dein Passwort sieht Raid Train nie.'],
  };
  const [tcls, ttitle, tsub] = tmap[tw.status] || tmap.disconnected;
  $('twitch-title').textContent = ttitle;
  $('twitch-sub').textContent = tsub;
  setDot($('dot-twitch'), connected ? 'ok' : tcls || 'err');
  tile('tile-twitch', connected ? 'ok' : tcls || 'warn', connected ? name : ttitle);
  $('device-box').classList.toggle('hidden', !tw.device);
  if (tw.device) { $('device-code').textContent = tw.device.userCode; $('device-link').href = tw.device.verificationUri; }
  $('btn-connect').classList.toggle('hidden', connected || !!tw.device);
  $('btn-disconnect').classList.toggle('hidden', !connected && tw.status !== 'expired');

  const emap = { connected: ['ok', 'Aktiv'], subscribing: ['warn', 'Wird eingerichtet …'], connecting: ['warn', 'Verbinde …'], reconnecting: ['warn', 'Neuer Versuch …'], error: ['err', 'Fehler'], stopped: ['', connected ? 'Aus' : 'Erst anmelden'] };
  const [ecls, etext] = emap[es.state] || ['', es.state];
  setStatus($('events-status'), ecls, etext);
  $('events-desc').textContent = es.error ? es.error : 'Verbindung zu Twitch für eingehende Raids und deinen Chat.';
  $('btn-reconnect').classList.toggle('hidden', !connected);
  tile('tile-events', ecls || 'warn', etext);

  // OBS-Quellen
  const ov = state.overlays;
  setDot($('dot-obs'), ov.obs ? 'ok' : 'warn');
  tile('tile-obs', ov.obs ? 'ok' : 'warn', ov.obs ? `${ov.obs} verbunden` : 'Nicht verbunden');
  $('overlay-status').textContent = ov.obs
    ? `${ov.obs} OBS-Browser-Quelle${ov.obs > 1 ? 'n' : ''} verbunden${ov.preview ? ` · ${ov.preview} Vorschau` : ''}.`
    : `Noch keine OBS-Quelle verbunden${ov.preview ? ' – Raids laufen solange in der Vorschau' : ''}. Raids warten in der Warteschlange, bis eine Quelle verbunden ist.`;
  if (state.obs?.info && !obsScenes.length) applyObsInfo(state.obs.info);

  // Version & Update
  const ap = state.app;
  $('side-version').textContent = `Version ${ap.version}`;
  $('appVersion').textContent = ap.version;
  $('appDate').textContent = ap.releaseDate ? `Veröffentlicht am ${new Date(ap.releaseDate).toLocaleDateString('de-DE')}` : '';
  renderUpdate(state.update, ap);

  renderCaptures();
  renderQueue();
}

function renderCaptures() {
  const cap = $('captures');
  if (!state.captures.length) { cap.className = 'list empty'; cap.textContent = 'Gerade läuft kein Raid. Sobald einer eingeht, siehst du hier live, wer einsteigt.'; return; }
  cap.className = 'list';
  cap.innerHTML = state.captures.map((c) => {
    const left = Math.max(0, (c.localEndsAt - Date.now()) / 1000);
    const pct = c.windowSeconds ? (1 - left / c.windowSeconds) * 100 : 100;
    return `<div class="item" data-ends="${c.localEndsAt}" data-win="${c.windowSeconds}">
      <div class="head"><span><b>${esc(c.leader?.name)}</b> <span class="tag ${c.test ? 'test' : 'live'}">${c.test ? 'Test' : 'Live'}</span></span>
      <span><b>${c.count}</b> Fahrgäste · noch <span class="left">${Math.ceil(left)}</span> s
      <button class="btn sm ghost" data-finish="${esc(c.id)}">Jetzt abfahren</button></span></div>
      <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="names">${c.recent.map(esc).join(', ') || 'Noch niemand eingestiegen'}</div></div>`;
  }).join('');
}

function renderQueue() {
  const q = $('queue');
  const qs = state.queue;
  if (!qs.current && !qs.items.length) { q.className = 'list empty'; q.textContent = 'Leer.'; } else {
    q.className = 'list';
    q.innerHTML = [
      qs.current ? `<div class="item"><div class="head"><span>▶ <b>${esc(qs.current.leader)}</b> · ${qs.current.count} Fahrgäste</span><span class="tag live">läuft</span></div></div>` : '',
      ...qs.items.map((r, i) => `<div class="item"><div class="head"><span>${i + 1}. <b>${esc(r.leader)}</b> · ${r.count} Fahrgäste</span><span class="tag ${r.test ? 'test' : ''}">${r.test ? 'Test' : 'wartet'}</span></div></div>`),
    ].join('');
  }
  const h = $('history');
  if (!state.history.length) { h.className = 'list empty'; h.textContent = 'Noch keine.'; return; }
  h.className = 'list';
  h.innerHTML = state.history.slice(0, 8).map((r) => `<div class="item"><div class="head"><span><b>${esc(r.leader)}</b> · ${r.count} Fahrgäste <span class="muted">(Twitch: ${r.viewers})</span></span><span class="muted">${r.test ? 'Test · ' : ''}${fmtAgo(r.at)}</span></div></div>`).join('');
}

setInterval(() => {
  $$('#captures .item').forEach((el) => {
    const left = Math.max(0, (Number(el.dataset.ends) - Date.now()) / 1000);
    const win = Number(el.dataset.win) || 1;
    el.querySelector('.left').textContent = Math.ceil(left);
    el.querySelector('.bar > i').style.width = `${Math.min(100, (1 - left / win) * 100)}%`;
  });
}, 250);
$('captures').addEventListener('click', async (e) => {
  const id = e.target.dataset.finish;
  if (id) await api('POST', '/api/capture/finish', { id }).catch((err) => toast(err.message, 'err'));
});

// ---- Updates --------------------------------------------------------------------------------
function renderUpdate(u, ap) {
  if (!u) return;
  const map = {
    idle: ['', 'Noch nicht geprüft.'],
    checking: ['', 'Suche nach Updates …'],
    current: ['ok', 'Du hast die aktuelle Version.'],
    available: ['warn', `Version ${u.latest} ist verfügbar.`],
    noasset: ['warn', `Version ${u.latest} ist angekündigt, das Paket fehlt noch.`],
    downloading: ['warn', `Lade herunter … ${u.progress || 0} %`],
    extracting: ['warn', 'Entpacke …'],
    restarting: ['ok', 'Update bereit – Raid Train startet neu …'],
    error: ['err', `Prüfung fehlgeschlagen: ${u.error}`],
  };
  const [cls, text] = map[u.status] || ['', u.status];
  $('update-status').innerHTML = `<span class="status ${cls}">${esc(text)}</span>${u.status === 'available' && !u.canInstall ? ' <span class="muted">– Installation nur in der Raid-Train-App.</span>' : ''}`;
  $('update-bar').classList.toggle('hidden', u.status !== 'downloading');
  $('update-bar').querySelector('i').style.width = `${u.progress || 0}%`;
  $('btn-update-install').classList.toggle('hidden', !(u.status === 'available' && u.canInstall));
  const link = $('update-link');
  link.classList.toggle('hidden', !u.url || !['available', 'noasset'].includes(u.status));
  if (u.url) link.href = u.url;
  const avail = u.status === 'available';
  $('badge-update').classList.toggle('hidden', !avail);
  tile('tile-update', avail ? 'warn' : 'ok', avail ? `Update ${u.latest} verfügbar` : `${ap.version} – aktuell`);
}
$('btn-update-check').onclick = () => api('POST', '/api/update/check').catch((e) => toast(e.message, 'err'));
$('btn-update-install').onclick = async () => {
  if (!confirm('Update jetzt installieren? Raid Train startet dabei neu. Einstellungen und Verbindungen bleiben erhalten.')) return;
  try { await api('POST', '/api/update/install'); } catch (e) { toast(e.message, 'err'); }
};

// ---- Twitch-Aktionen --------------------------------------------------------------------------
$('btn-connect').onclick = async () => {
  try {
    await saveNow();
    const d = await api('POST', '/api/twitch/connect');
    window.open(d.verificationUri, '_blank'); // in der App: Standardbrowser
  } catch (e) { toast(e.message, 'err'); }
};
$('btn-cancel').onclick = (e) => { e.preventDefault(); api('POST', '/api/twitch/cancel').catch((err) => toast(err.message, 'err')); };
$('btn-disconnect').onclick = async () => {
  if (!confirm('Von Twitch abmelden? Raids werden dann nicht mehr erkannt.')) return;
  await api('POST', '/api/twitch/disconnect').catch((e) => toast(e.message, 'err'));
};
$('btn-reconnect').onclick = () => api('POST', '/api/twitch/reconnect').then(() => toast('Wird neu verbunden …', 'ok')).catch((e) => toast(e.message, 'err'));

// ---- Test-Raid & Warteschlange ----------------------------------------------------------------
$('countSeg').addEventListener('click', (e) => {
  const n = e.target.dataset.n;
  if (n == null) return;
  $('testCount').value = n;
  $$('#countSeg button').forEach((b) => b.classList.toggle('on', b === e.target));
  scheduleSave();
});
$('testCount').addEventListener('input', () => $$('#countSeg button').forEach((b) => b.classList.toggle('on', b.dataset.n === $('testCount').value)));
$('modeSeg').addEventListener('click', (e) => {
  if (!e.target.dataset.mode) return;
  setTestMode(e.target.dataset.mode);
  scheduleSave();
});
$('btn-test').onclick = async () => {
  try {
    const r = await api('POST', '/api/test-raid', { count: Number($('testCount').value), leaderName: $('testLeader').value, mode: testMode, windowSeconds: Number($('testWindow').value) });
    toast(r.overlays ? 'Test-Raid gestartet' : 'Test-Raid wartet, bis eine OBS-Quelle oder die Vorschau verbunden ist', 'ok');
  } catch (e) { toast(e.message, 'err'); }
};
$('btn-skip').onclick = () => api('POST', '/api/queue/skip').catch((e) => toast(e.message, 'err'));
$('btn-clear').onclick = () => api('POST', '/api/queue/clear').catch((e) => toast(e.message, 'err'));

// ---- Durchsage probehören ---------------------------------------------------------------------
$('btn-announce-test').onclick = async () => {
  const st = $('announce-status');
  st.textContent = 'Erzeuge Durchsage …';
  try {
    const { url } = await api('POST', '/api/announce/test', { text: $('announcementText').value, leader: $('testLeader').value || 'Testraider' });
    st.textContent = 'Spielt …';
    const { playAnnouncement } = await import('/overlay/audio.js');
    await playAnnouncement(url, Number($('volume').value));
    st.textContent = '';
  } catch (e) { st.textContent = e.message; }
};

// ---- Vorschau -------------------------------------------------------------------------------
function fitPreview() {
  const box = $('preview');
  if (box.clientWidth) $('previewFrame').style.transform = `scale(${box.clientWidth / 1920})`;
}
function togglePreview() {
  const on = $('previewOn').checked;
  $('preview').classList.toggle('hidden', !on);
  $('previewFrame').src = on ? '/overlay?preview=1&mute=1' : 'about:blank';
  fitPreview();
}
$('previewOn').addEventListener('change', togglePreview);
window.addEventListener('resize', fitPreview);

// ---- Protokoll ------------------------------------------------------------------------------
function addLog(entry) {
  const log = $('log');
  const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
  const d = document.createElement('div');
  d.className = entry.level;
  d.innerHTML = `<span class="t">${new Date(entry.ts).toLocaleTimeString('de-DE')}</span>${esc(entry.scope)}: ${esc(entry.msg)}`;
  log.appendChild(d);
  while (log.childElementCount > 400) log.firstElementChild.remove();
  if (atBottom) log.scrollTop = log.scrollHeight;
}

// ---- WebSocket ------------------------------------------------------------------------------
let retry = 0;
let appVersion = null;
function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=admin`);
  ws.onopen = () => { retry = 0; $('conn').innerHTML = '<span class="dot ok"></span>Verbunden'; };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'hello') {
      if (appVersion && msg.version && msg.version !== appVersion) { location.reload(); return; }
      appVersion = msg.version || appVersion;
    } else if (msg.type === 'state') { state = msg.state; renderState(); }
    else if (msg.type === 'settings') { settings = msg.settings; fillForm(settings); }
    else if (msg.type === 'logs') { $('log').innerHTML = ''; msg.entries.forEach(addLog); }
    else if (msg.type === 'log') addLog(msg.entry);
  };
  ws.onclose = () => {
    $('conn').innerHTML = '<span class="dot err"></span>Server nicht erreichbar';
    setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
  };
}

showPage();
togglePreview();
connect();
