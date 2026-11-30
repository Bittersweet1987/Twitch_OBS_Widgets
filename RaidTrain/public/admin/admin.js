// Einstellungsseite: liest/schreibt Einstellungen per REST, erhält Live-Status per WebSocket.
const $ = (id) => document.getElementById(id);
let settings = null;
let state = null;
let saveTimer = null;
let suppress = false;

// ---- API ------------------------------------------------------------------------------------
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

function toast(msg, err = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = `toast${err ? ' err' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 4500);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Einstellungen ins Formular / aus dem Formular -------------------------------------------
const PRESETS = ['10', '15', '20', '30', '45', '60', '90', '120'];
function fillForm(s) {
  suppress = true;
  $('clientId').value = s.twitch.clientId;
  const w = String(s.capture.windowSeconds);
  if (PRESETS.includes(w)) { $('windowPreset').value = w; $('windowSeconds').classList.add('hidden'); } else { $('windowPreset').value = 'custom'; $('windowSeconds').classList.remove('hidden'); }
  $('windowSeconds').value = s.capture.windowSeconds;
  $('ignoreBroadcaster').checked = s.capture.ignoreBroadcaster;
  $('ignoreKnownBots').checked = s.capture.ignoreKnownBots;
  if (document.activeElement !== $('ignoredUsers')) $('ignoredUsers').value = s.capture.ignoredUsers.join('\n');
  $('enabled').checked = s.animation.enabled;
  $('speed').value = s.animation.speed;
  $('speedLabel').textContent = `${Number(s.animation.speed).toFixed(2)}×`;
  $('minViewers').value = s.animation.minViewers;
  $('showLeaderName').checked = s.animation.showLeaderName;
  $('showParticipantNames').checked = s.animation.showParticipantNames;
  $('background').value = s.animation.background;
  if (document.activeElement !== $('stationNameTh')) $('stationNameTh').value = s.animation.stationNameTh;
  if (document.activeElement !== $('stationNameEn')) $('stationNameEn').value = s.animation.stationNameEn;
  $('audioEnabled').checked = s.audio.enabled;
  $('volume').value = s.audio.volume;
  $('volumeLabel').textContent = `${Math.round(s.audio.volume * 100)} %`;
  $('announcement').checked = s.audio.announcement !== false;
  if (document.activeElement !== $('announcementText')) $('announcementText').value = s.audio.announcementText || '';
  $('obsUrl').value = `${location.origin}/overlay`;
  if (document.activeElement !== $('obsHost')) $('obsHost').value = s.obs.host;
  if (document.activeElement !== $('obsPort')) $('obsPort').value = s.obs.port;
  $('obsPassword').placeholder = s.obs.hasPassword ? '•••••••• (gespeichert – leer lassen = unverändert)' : 'kein Passwort';
  document.querySelectorAll('input[name=obsMode]').forEach((r) => { r.checked = r.value === s.obs.mode; });
  if (document.activeElement !== $('obsSceneName')) $('obsSceneName').value = s.obs.sceneName;
  if (document.activeElement !== $('obsSourceName')) $('obsSourceName').value = s.obs.sourceName;
  obsEmbed = new Set(s.obs.embedInto || []);
  obsExisting = s.obs.existingScene || '';
  renderObsScenes();
  updateObsMode();
  suppress = false;
}

// ---- OBS --------------------------------------------------------------------------------------
let obsScenes = [];
let obsEmbed = new Set();
let obsExisting = '';
function updateObsMode() {
  const mode = document.querySelector('input[name=obsMode]:checked')?.value || 'new';
  $('obs-new').classList.toggle('hidden', mode !== 'new');
  $('obs-existing').classList.toggle('hidden', mode !== 'existing');
}
function renderObsScenes() {
  const list = $('obsEmbed');
  if (!obsScenes.length) return;
  const own = $('obsSceneName').value.trim();
  list.className = 'checklist';
  list.innerHTML = obsScenes.filter((n) => n !== own).map((n) => `<label><input type="checkbox" value="${esc(n)}" ${obsEmbed.has(n) ? 'checked' : ''}> ${esc(n)}</label>`).join('') || '<span class="muted">Keine weiteren Szenen.</span>';
  const sel = $('obsExisting');
  sel.innerHTML = obsScenes.map((n) => `<option value="${esc(n)}" ${n === obsExisting ? 'selected' : ''}>${esc(n)}</option>`).join('');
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
      stationNameTh: $('stationNameTh').value,
      stationNameEn: $('stationNameEn').value,
    },
    audio: { enabled: $('audioEnabled').checked, volume: Number($('volume').value), announcement: $('announcement').checked, announcementText: $('announcementText').value },
    obs: {
      host: $('obsHost').value.trim(),
      port: Number($('obsPort').value),
      ...($('obsPassword').value ? { password: $('obsPassword').value } : {}),
      mode: document.querySelector('input[name=obsMode]:checked')?.value || 'new',
      sceneName: $('obsSceneName').value.trim(),
      existingScene: $('obsExisting').value || obsExisting,
      sourceName: $('obsSourceName').value.trim(),
      embedInto: [...document.querySelectorAll('#obsEmbed input:checked')].map((c) => c.value),
    },
  };
}

function scheduleSave() {
  if (suppress) return;
  $('speedLabel').textContent = `${Number($('speed').value).toFixed(2)}×`;
  $('volumeLabel').textContent = `${Math.round(Number($('volume').value) * 100)} %`;
  $('windowSeconds').classList.toggle('hidden', $('windowPreset').value !== 'custom');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      settings = await api('PUT', '/api/settings', readForm());
      const el = $('saved');
      el.classList.add('show');
      setTimeout(() => el.classList.remove('show'), 1400);
    } catch (e) { toast(`Speichern fehlgeschlagen: ${e.message}`, true); }
  }, 350);
}

document.querySelectorAll('input, select, textarea').forEach((el) => {
  if (['testCount', 'testLeader', 'testWindow', 'obsUrl', 'previewOn'].includes(el.id) || el.name === 'mode') return;
  el.addEventListener(el.type === 'range' || el.tagName === 'TEXTAREA' || el.type === 'text' || el.type === 'number' ? 'input' : 'change', scheduleSave);
});
$('windowPreset').addEventListener('change', () => {
  if ($('windowPreset').value !== 'custom') $('windowSeconds').value = $('windowPreset').value;
});

// ---- Status-Anzeige ---------------------------------------------------------------------------
function fmtAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `vor ${s} s`;
  if (s < 3600) return `vor ${Math.round(s / 60)} min`;
  return new Date(ts).toLocaleTimeString('de-DE');
}

function renderState() {
  if (!state) return;
  const tw = state.twitch;
  const es = state.eventsub;
  const box = $('twitch-status');
  const pill = $('pill-twitch');
  const connected = tw.status === 'connected';
  if (connected) {
    box.className = 'status-box ok';
    box.innerHTML = `✓ Angemeldet als <b>${esc(tw.user?.displayName || tw.user?.login)}</b>`;
    pill.className = 'pill ok'; pill.textContent = `Twitch: ${tw.user?.login}`;
  } else if (tw.status === 'pending') {
    box.className = 'status-box warn'; box.textContent = 'Warte auf die Bestätigung bei Twitch …';
    pill.className = 'pill warn'; pill.textContent = 'Twitch: wartet';
  } else if (tw.status === 'expired') {
    box.className = 'status-box warn'; box.textContent = tw.error || 'Die Anmeldung ist abgelaufen. Bitte erneut anmelden.';
    pill.className = 'pill warn'; pill.textContent = 'Twitch: neu anmelden';
  } else if (tw.status === 'error') {
    box.className = 'status-box err'; box.textContent = tw.error || 'Fehler';
    pill.className = 'pill err'; pill.textContent = 'Twitch: Fehler';
  } else {
    box.className = 'status-box'; box.textContent = 'Nicht angemeldet. Ein Klick auf „Mit Twitch anmelden“ genügt.';
    pill.className = 'pill'; pill.textContent = 'Twitch: nicht angemeldet';
  }
  $('device-box').classList.toggle('hidden', !tw.device);
  if (tw.device) {
    $('device-code').textContent = tw.device.userCode;
    $('device-link').href = tw.device.verificationUri;
  }
  $('twitch-hint').classList.toggle('hidden', connected || !!tw.device);
  $('btn-connect').classList.toggle('hidden', connected || !!tw.device);
  $('btn-disconnect').classList.toggle('hidden', !connected && tw.status !== 'expired');
  $('btn-reconnect').classList.toggle('hidden', !connected);

  const esPill = $('pill-eventsub');
  const esMap = { connected: ['ok', 'verbunden'], subscribing: ['warn', 'abonniert …'], connecting: ['warn', 'verbinde …'], reconnecting: ['warn', 'neuer Versuch …'], error: ['err', 'Fehler'], stopped: ['', 'aus'] };
  const [cls, label] = esMap[es.state] || ['', es.state];
  esPill.className = `pill ${cls}`;
  esPill.textContent = `EventSub: ${label}`;
  esPill.title = es.error || '';
  if (connected && es.error) { box.innerHTML += `<br><small class="muted">EventSub: ${esc(es.error)}</small>`; }

  const ov = state.overlays;
  const obsPill = $('pill-obs');
  obsPill.className = `pill ${ov.obs ? 'ok' : 'warn'}`;
  obsPill.textContent = ov.obs ? `OBS: ${ov.obs} Quelle${ov.obs > 1 ? 'n' : ''}` : 'OBS: nicht verbunden';
  const os = $('overlay-status');
  os.className = `status-box ${ov.obs ? 'ok' : 'warn'}`;
  os.innerHTML = ov.obs
    ? `✓ ${ov.obs} OBS-Browser-Quelle${ov.obs > 1 ? 'n' : ''} verbunden${ov.preview ? `, ${ov.preview} Vorschau` : ''}.`
    : `Noch keine OBS-Browser-Quelle verbunden${ov.preview ? ` (Vorschau aktiv – Raids werden dort abgespielt)` : ''}. Raids warten in der Warteschlange, bis eine Quelle verbunden ist.`;

  // Version & Update
  const ap = state.app;
  $('appVersion').textContent = ap.version;
  $('appDate').textContent = ap.releaseDate ? `(${ap.releaseDate})` : '';
  renderUpdate(state.update);
  // OBS-Verbindungsstatus
  if (state.obs && state.obs.checkedAt) {
    const ts = $('obs-test-status');
    ts.textContent = state.obs.connected ? `✓ verbunden${state.obs.info ? ` (OBS ${state.obs.info.obsVersion})` : ''}` : `✗ ${state.obs.error || 'nicht verbunden'}`;
    ts.style.color = state.obs.connected ? 'var(--ok)' : 'var(--err)';
    if (state.obs.info?.scenes) { obsScenes = state.obs.info.scenes; renderObsScenes(); }
  }

  // Erfassungen
  const cap = $('captures');
  if (!state.captures.length) { cap.className = 'list empty'; cap.textContent = 'Keine laufende Erfassung.'; } else {
    cap.className = 'list';
    cap.innerHTML = state.captures.map((c) => {
      const left = Math.max(0, (c.localEndsAt - Date.now()) / 1000);
      const pct = c.windowSeconds ? (1 - left / c.windowSeconds) * 100 : 100;
      return `<div class="item" data-ends="${c.localEndsAt}" data-win="${c.windowSeconds}">
        <div class="head"><b>${esc(c.leader?.name)}</b> <span class="tag ${c.test ? 'test' : 'live'}">${c.test ? 'Test' : 'Live'}</span>
        <span><b>${c.count}</b> erfasst · <span class="left">${Math.ceil(left)}</span> s</span>
        <button class="btn ghost" data-finish="${esc(c.id)}">Jetzt abschließen</button></div>
        <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="names">${c.recent.map(esc).join(', ') || '–'}</div></div>`;
    }).join('');
  }
  // Warteschlange
  const q = $('queue');
  const qs = state.queue;
  if (!qs.current && !qs.items.length) { q.className = 'list empty'; q.textContent = 'Leer.'; } else {
    q.className = 'list';
    q.innerHTML = [
      qs.current ? `<div class="item"><div class="head"><span>▶ <b>${esc(qs.current.leader)}</b> – ${qs.current.count} Teilnehmer</span><span class="tag ${qs.current.test ? 'test' : 'live'}">läuft</span></div></div>` : '',
      ...qs.items.map((r, i) => `<div class="item"><div class="head"><span>${i + 1}. <b>${esc(r.leader)}</b> – ${r.count} Teilnehmer</span><span class="tag ${r.test ? 'test' : 'live'}">${r.test ? 'Test' : 'wartet'}</span></div></div>`),
    ].join('');
  }
  const h = $('history');
  if (!state.history.length) { h.className = 'list empty'; h.textContent = 'Noch keine.'; } else {
    h.className = 'list';
    h.innerHTML = state.history.map((r) => `<div class="item"><div class="head"><span><b>${esc(r.leader)}</b> · ${r.count} erfasst <span class="muted">(Twitch: ${r.viewers})</span></span><span class="muted">${r.test ? 'Test · ' : ''}${fmtAgo(r.at)}</span></div></div>`).join('');
  }
}

setInterval(() => {
  document.querySelectorAll('#captures .item').forEach((el) => {
    const left = Math.max(0, (Number(el.dataset.ends) - Date.now()) / 1000);
    const win = Number(el.dataset.win) || 1;
    el.querySelector('.left').textContent = Math.ceil(left);
    el.querySelector('.bar > i').style.width = `${Math.min(100, (1 - left / win) * 100)}%`;
  });
}, 250);

$('captures').addEventListener('click', async (e) => {
  const id = e.target.dataset.finish;
  if (id) await api('POST', '/api/capture/finish', { id }).catch((err) => toast(err.message, true));
});

// ---- Protokoll --------------------------------------------------------------------------------
function addLog(entry) {
  const log = $('log');
  const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
  const d = document.createElement('div');
  d.className = entry.level;
  d.innerHTML = `<span class="t">${new Date(entry.ts).toLocaleTimeString('de-DE')}</span> ${esc(entry.scope)}: ${esc(entry.msg)}`;
  log.appendChild(d);
  while (log.childElementCount > 300) log.firstElementChild.remove();
  if (atBottom) log.scrollTop = log.scrollHeight;
}

// ---- Aktionen ---------------------------------------------------------------------------------
$('btn-connect').onclick = async () => {
  try {
    clearTimeout(saveTimer);
    settings = await api('PUT', '/api/settings', readForm());
    const d = await api('POST', '/api/twitch/connect');
    // In der App öffnet sich der Standardbrowser (dort bist du meist schon bei Twitch angemeldet)
    window.open(d.verificationUri, '_blank');
  } catch (e) { toast(e.message, true); }
};
$('btn-cancel').onclick = (e) => { e.preventDefault(); api('POST', '/api/twitch/cancel').catch((err) => toast(err.message, true)); };
$('btn-disconnect').onclick = async () => {
  if (!confirm('Von Twitch abmelden? Raids werden dann nicht mehr erkannt.')) return;
  await api('POST', '/api/twitch/disconnect').catch((e) => toast(e.message, true));
};
$('btn-reconnect').onclick = () => api('POST', '/api/twitch/reconnect').then(() => toast('EventSub wird neu verbunden …')).catch((e) => toast(e.message, true));
$('btn-copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('obsUrl').value); toast('Adresse kopiert.'); } catch { $('obsUrl').select(); document.execCommand('copy'); toast('Adresse kopiert.'); }
};
$('countSeg').addEventListener('click', (e) => {
  const n = e.target.dataset.n;
  if (n == null) return;
  $('testCount').value = n;
  document.querySelectorAll('#countSeg button').forEach((b) => b.classList.toggle('on', b === e.target));
});
$('testCount').addEventListener('input', () => document.querySelectorAll('#countSeg button').forEach((b) => b.classList.toggle('on', b.dataset.n === $('testCount').value)));
$('btn-test').onclick = async () => {
  const mode = document.querySelector('input[name=mode]:checked').value;
  try {
    const r = await api('POST', '/api/test-raid', { count: Number($('testCount').value), leaderName: $('testLeader').value, mode, windowSeconds: Number($('testWindow').value) });
    toast(r.overlays ? 'Test-Raid gestartet.' : 'Test-Raid erstellt – er startet, sobald eine Browser-Quelle oder die Vorschau verbunden ist.');
  } catch (e) { toast(e.message, true); }
};
$('btn-skip').onclick = () => api('POST', '/api/queue/skip').catch((e) => toast(e.message, true));
$('btn-clear').onclick = () => api('POST', '/api/queue/clear').catch((e) => toast(e.message, true));

// ---- OBS-Aktionen -----------------------------------------------------------------------------
document.querySelectorAll('input[name=obsMode]').forEach((r) => r.addEventListener('change', updateObsMode));
$('obsSceneName').addEventListener('input', renderObsScenes);
$('obsEmbed').addEventListener('change', (e) => { if (e.target.type === 'checkbox') { if (e.target.checked) obsEmbed.add(e.target.value); else obsEmbed.delete(e.target.value); scheduleSave(); } });
$('obsExisting').addEventListener('change', () => { obsExisting = $('obsExisting').value; scheduleSave(); });
async function saveNow() {
  clearTimeout(saveTimer);
  settings = await api('PUT', '/api/settings', readForm());
  $('obsPassword').value = '';
}
$('btn-obs-test').onclick = async () => {
  const ts = $('obs-test-status');
  ts.textContent = 'Verbinde …'; ts.style.color = '';
  try {
    await saveNow();
    const r = await api('POST', '/api/obs/test');
    obsScenes = r.info.scenes;
    renderObsScenes();
    ts.textContent = `✓ verbunden (OBS ${r.info.obsVersion}, ${r.info.scenes.length} Szenen, ${r.info.canvas.width}×${r.info.canvas.height})`;
    ts.style.color = 'var(--ok)';
  } catch (e) { ts.textContent = `✗ ${e.message}`; ts.style.color = 'var(--err)'; }
};
$('btn-obs-setup').onclick = async () => {
  const box = $('obs-result');
  box.className = 'status-box'; box.textContent = 'Richte OBS ein …';
  try {
    await saveNow();
    const r = await api('POST', '/api/obs/setup', {});
    obsScenes = r.info.scenes; renderObsScenes();
    box.className = 'status-box ok';
    box.innerHTML = `✓ Fertig: ${r.steps.length ? r.steps.map(esc).join(' · ') : 'alles war schon eingerichtet'}.<br><small class="muted">Auflösung ${r.canvas.width}×${r.canvas.height}, Quelle liegt ganz oben.</small>`;
  } catch (e) { box.className = 'status-box err'; box.textContent = `✗ ${e.message}`; }
};

// ---- Durchsage probehören ---------------------------------------------------------------------
$('btn-announce-test').onclick = async () => {
  const st = $('announce-status');
  st.textContent = 'Erzeuge Durchsage …';
  try {
    const { url } = await api('POST', '/api/announce/test', { text: $('announcementText').value, leader: $('testLeader').value || 'Testraider' });
    const { playAnnouncement } = await import('/overlay/audio.js');
    await playAnnouncement(url, Number($('volume').value));
    st.textContent = '';
  } catch (e) { st.textContent = e.message; }
};

// ---- Updates ----------------------------------------------------------------------------------
function renderUpdate(u) {
  if (!u) return;
  const box = $('update-status');
  const bar = $('update-bar');
  const pill = $('pill-update');
  const map = {
    idle: ['', 'Noch nicht geprüft.'],
    checking: ['', 'Suche nach Updates …'],
    current: ['ok', u.latest ? `Du hast die aktuelle Version.` : 'Du hast die aktuelle Version (noch keine Veröffentlichung auf GitHub).'],
    available: ['warn', `Neue Version ${u.latest} verfügbar.`],
    noasset: ['warn', `Version ${u.latest} ist angekündigt, das Paket fehlt noch.`],
    downloading: ['warn', `Lade Update herunter … ${u.progress || 0} %`],
    extracting: ['warn', 'Entpacke Update …'],
    restarting: ['ok', 'Update bereit – Raid Train startet neu …'],
    error: ['err', `Update-Prüfung fehlgeschlagen: ${u.error}`],
  };
  const [cls, text] = map[u.status] || ['', u.status];
  box.className = `status-box ${cls}`;
  box.textContent = text + (u.status === 'available' && !u.canInstall ? ' (Installation nur in der Raid-Train-App möglich.)' : '');
  bar.classList.toggle('hidden', u.status !== 'downloading');
  bar.querySelector('i').style.width = `${u.progress || 0}%`;
  $('btn-update-install').classList.toggle('hidden', !(u.status === 'available' && u.canInstall));
  const link = $('update-link');
  link.classList.toggle('hidden', !u.url || !(u.status === 'available' || u.status === 'noasset'));
  if (u.url) link.href = u.url;
  pill.classList.toggle('hidden', u.status !== 'available');
  pill.textContent = `Update ${u.latest || ''} verfügbar`;
}
$('pill-update').onclick = () => $('card-update').scrollIntoView({ behavior: 'smooth' });
$('btn-update-check').onclick = () => api('POST', '/api/update/check').catch((e) => toast(e.message, true));
$('btn-update-install').onclick = async () => {
  if (!confirm('Update jetzt installieren? Raid Train startet dabei neu. Einstellungen und Verbindungen bleiben erhalten.')) return;
  try { await api('POST', '/api/update/install'); } catch (e) { toast(e.message, true); }
};

// ---- Vorschau ---------------------------------------------------------------------------------
function fitPreview() {
  const box = $('preview');
  $('previewFrame').style.transform = `scale(${box.clientWidth / 1920})`;
}
function togglePreview() {
  const on = $('previewOn').checked;
  $('preview').classList.toggle('hidden', !on);
  $('previewFrame').src = on ? '/overlay?preview=1&mute=1' : 'about:blank';
  fitPreview();
}
$('previewOn').addEventListener('change', togglePreview);
window.addEventListener('resize', fitPreview);
togglePreview();

// ---- WebSocket --------------------------------------------------------------------------------
let retry = 0;
function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=admin`);
  ws.onopen = () => { retry = 0; };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'state') { state = msg.state; renderState(); }
    else if (msg.type === 'settings') { settings = msg.settings; fillForm(settings); }
    else if (msg.type === 'logs') { $('log').innerHTML = ''; msg.entries.forEach(addLog); }
    else if (msg.type === 'log') addLog(msg.entry);
  };
  ws.onclose = () => {
    const pill = $('pill-twitch');
    pill.className = 'pill err';
    pill.textContent = 'Server nicht erreichbar';
    setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
  };
}
connect();
