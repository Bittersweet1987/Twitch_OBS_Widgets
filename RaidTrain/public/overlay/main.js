// OBS-Browser-Quelle: Verbindung zum Raid Train-Server (WebSocket, automatische Wiederverbindung).
// Zeigt die Sammelphase live (Bahnhof, Countdown, eintreffende Chatter), spielt danach den Raid ab
// und meldet Start/Ende zurück. Im Leerlauf ist die Seite vollständig transparent.
import { BandDirector } from './band.js';
import { TrainAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const role = params.get('preview') ? 'preview' : 'overlay';
if (role === 'preview') document.body.classList.add('preview');
const statusEl = document.getElementById('status');
const canvas = document.getElementById('stage');
const audio = new TrainAudio();
const director = new BandDirector(canvas, audio);
const muted = !!params.get('mute');
if (params.get('t') != null) director.debugTime = Number(params.get('t'));

let ws = null;
let retry = 0;
let currentId = null;

function setStatus(text) {
  statusEl.textContent = text;
}

function send(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function applySettings(s) {
  if (muted) s.audio = { ...s.audio, enabled: false };
  director.setSettings(s);
}

async function play(raid) {
  if (currentId === raid.id && director.playing) return; // läuft bereits (z. B. nach Reconnect)
  currentId = raid.id;
  const { duration, done } = director.play(raid);
  send({ type: 'started', id: raid.id, duration: Math.round(duration * 1000) });
  setStatus(`Spielt: ${raid.leader?.name} (${raid.participants.length})`);
  const res = await done;
  if (currentId === raid.id) {
    currentId = null;
    if (!res.aborted) send({ type: 'done', id: raid.id });
    setStatus('Bereit');
  }
}

// Version, mit der diese Seite ausgeliefert wurde (der Server setzt sie in overlay.html ein)
const pageVersion = /^\d/.test(window.RT_VERSION || '') ? window.RT_VERSION : null;
let serverVersion = pageVersion;
let reloading = false;
/** Nach einem Update neu laden, sobald keine Animation läuft – mit neuer Adresse, damit OBS nichts aus dem Cache nimmt. */
function reloadWhenIdle(version) {
  if (reloading) return;
  if (director.busy) { setTimeout(() => reloadWhenIdle(version), 2000); return; }
  reloading = true;
  const url = new URL(location.href);
  url.searchParams.set('v', version || String(Date.now()));
  location.replace(url.toString());
}

function handle(msg) {
  switch (msg.type) {
    case 'hello':
      // Neue App-Version (nach einem Update): Seite neu laden, sobald gerade keine Animation läuft
      if (serverVersion && msg.version && msg.version !== serverVersion) { reloadWhenIdle(msg.version); return; }
      serverVersion = msg.version || serverVersion;
      applySettings(msg.settings);
      break;
    case 'settings':
      applySettings(msg.settings);
      break;
    case 'gather-start':
      director.gather(msg.raid, msg.remainingMs, []);
      break;
    case 'gather-sync':
      director.gather(msg.raid, msg.remainingMs, msg.participants || []);
      break;
    case 'gather-join':
      director.join(msg.id, msg.participant);
      break;
    case 'gather-announce':
      director.setAnnouncement(msg.id, msg.url);
      break;
    case 'gather-cancel':
      director.cancelGather(msg.id);
      break;
    case 'play':
      play(msg.raid).catch((e) => { console.error(e); send({ type: 'done', id: msg.raid.id }); currentId = null; });
      break;
    case 'stop':
      currentId = null;
      director.stop();
      break;
    default:
  }
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const host = location.host || 'localhost:4580';
  ws = new WebSocket(`${proto}://${host}/ws?role=${role}`);
  ws.onopen = () => { retry = 0; setStatus('Bereit'); };
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handle(msg);
  };
  ws.onclose = () => {
    ws = null;
    const delay = Math.min(10000, 500 * 2 ** retry++);
    setStatus(`Getrennt – neuer Versuch in ${Math.round(delay / 1000)} s`);
    setTimeout(connect, delay);
  };
  ws.onerror = () => { /* onclose folgt */ };
}

// Lokaler Test ohne Server: overlay.html?demo=12&gather=10 (Sammelphase in Sekunden, 0 = ohne)
if (params.get('demo') != null) {
  import('./demo.js').then(({ demoRaid }) => {
    applySettings({
      animation: { speed: Number(params.get('speed') || 1), showLeaderName: true, showParticipantNames: true, background: params.get('bg') || 'transparent', country: params.get('country') || 'TH', vehicle: params.get('vehicle') || 'train' },
      audio: { enabled: !muted && params.get('sound') === '1', volume: 0.6 },
    });
    const n = params.get('demo') === '' ? 10 : Math.max(0, Number(params.get('demo')) || 0);
    const g = Number(params.get('gather') ?? 10);
    const loop = () => {
      const raid = demoRaid(n);
      if (g > 0) {
        const script = raid.participants.map((p, i) => ({ t: 0.6 + (g * 0.85 * i) / Math.max(1, n), p }));
        script.push({ t: g, play: raid });
        director.gather({ ...raid, participants: [] }, g * 1000, [], script);
        const wait = () => (director.playing ? director.st.done.then(() => setTimeout(loop, 1500)) : setTimeout(wait, 200));
        if (director.debugTime == null) wait();
      } else {
        play(raid).then(() => setTimeout(loop, 1500));
      }
    };
    loop();
  });
} else {
  connect();
}

// Fehler nie sichtbar anzeigen (OBS), nur in der Konsole protokollieren
window.addEventListener('error', (e) => { console.error(e.message); e.preventDefault(); });
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); e.preventDefault(); });
