// OBS-Anbindung über obs-websocket v5 (in OBS 28+ eingebaut: Werkzeuge → WebSocket-Servereinstellungen).
// Legt die Raid Train-Browser-Quelle an – entweder in einer neuen Szene (optional zusätzlich als
// verschachtelte Szene in bestehende Szenen eingebettet) oder direkt in einer bestehenden Szene.
import crypto from 'node:crypto';

const sha256b64 = (s) => crypto.createHash('sha256').update(s).digest('base64');

/** Authentifizierungs-String nach obs-websocket-Protokoll. */
export function obsAuth(password, salt, challenge) {
  return sha256b64(sha256b64(password + salt) + challenge);
}

export class ObsSession {
  constructor({ host = '127.0.0.1', port = 4455, password = '' }, { WebSocketImpl = globalThis.WebSocket, timeoutMs = 4000 } = {}) {
    this.url = `ws://${host}:${port}`;
    this.password = password;
    this.WS = WebSocketImpl;
    this.timeoutMs = timeoutMs;
    this.pending = new Map();
    this.seq = 0;
  }

  connect() {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new this.WS(this.url); } catch (e) { reject(new Error(`OBS nicht erreichbar: ${e.message}`)); return; }
      this.ws = ws;
      const fail = (msg) => { clearTimeout(timer); try { ws.close(); } catch { /* egal */ } reject(new Error(msg)); };
      const timer = setTimeout(() => fail('OBS antwortet nicht. Läuft OBS und ist der WebSocket-Server aktiviert?'), this.timeoutMs);
      ws.onerror = () => {};
      ws.onclose = (ev) => {
        if (ev.code === 4009) fail('Das OBS-WebSocket-Passwort ist falsch.');
        else fail(`OBS nicht erreichbar (${this.url}). Läuft OBS und ist der WebSocket-Server aktiviert?`);
        for (const p of this.pending.values()) p.reject(new Error('Verbindung zu OBS getrennt.'));
        this.pending.clear();
      };
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.op === 0) {
          const d = { rpcVersion: 1 };
          if (msg.d.authentication) {
            if (!this.password) { fail('OBS verlangt ein Passwort (OBS → Werkzeuge → WebSocket-Servereinstellungen).'); return; }
            d.authentication = obsAuth(this.password, msg.d.authentication.salt, msg.d.authentication.challenge);
          }
          ws.send(JSON.stringify({ op: 1, d }));
        } else if (msg.op === 2) {
          clearTimeout(timer);
          ws.onclose = () => {
            for (const p of this.pending.values()) p.reject(new Error('Verbindung zu OBS getrennt.'));
            this.pending.clear();
          };
          resolve(this);
        } else if (msg.op === 7) {
          const p = this.pending.get(msg.d.requestId);
          if (!p) return;
          this.pending.delete(msg.d.requestId);
          clearTimeout(p.timer);
          const st = msg.d.requestStatus;
          if (st.result) p.resolve(msg.d.responseData || {});
          else p.reject(Object.assign(new Error(st.comment || `OBS-Fehler ${st.code}`), { code: st.code }));
        }
      };
    });
  }

  request(requestType, requestData = {}) {
    return new Promise((resolve, reject) => {
      const requestId = `ht-${++this.seq}`;
      const timer = setTimeout(() => { this.pending.delete(requestId); reject(new Error(`OBS hat auf ${requestType} nicht geantwortet.`)); }, this.timeoutMs);
      this.pending.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  close() {
    try { this.ws?.close(1000); } catch { /* egal */ }
  }
}

async function withObs(cfg, fn, opts) {
  const s = new ObsSession(cfg, opts);
  await s.connect();
  try { return await fn(s); } finally { s.close(); }
}

/** Verbindung testen und Szenenliste holen. */
export function obsInfo(cfg, opts) {
  return withObs(cfg, async (s) => {
    const v = await s.request('GetVersion');
    const list = await s.request('GetSceneList');
    const video = await s.request('GetVideoSettings');
    return {
      obsVersion: v.obsVersion,
      wsVersion: v.obsWebSocketVersion,
      scenes: (list.scenes || []).map((x) => x.sceneName).reverse(), // Reihenfolge wie in OBS
      currentScene: list.currentProgramSceneName,
      canvas: { width: video.baseWidth, height: video.baseHeight },
    };
  }, opts);
}

/**
 * Browser-Quelle anlegen/aktualisieren.
 * @param {object} cfg   Verbindung { host, port, password }
 * @param {object} o     { mode: 'new'|'existing', sceneName, sourceName, url, embedInto: string[] }
 */
export function obsSetup(cfg, o, opts) {
  return withObs(cfg, async (s) => {
    const sceneName = String(o.sceneName || '').trim();
    const sourceName = String(o.sourceName || 'Raid Train').trim();
    if (!sceneName) throw new Error('Bitte einen Szenennamen angeben.');
    const video = await s.request('GetVideoSettings');
    const list = await s.request('GetSceneList');
    const scenes = (list.scenes || []).map((x) => x.sceneName);
    const steps = [];

    if (!scenes.includes(sceneName)) {
      if (o.mode === 'existing') throw new Error(`Die Szene „${sceneName}“ gibt es in OBS nicht.`);
      await s.request('CreateScene', { sceneName });
      steps.push(`Szene „${sceneName}“ erstellt`);
    }

    // Browser-Quelle in Canvas-Auflösung, damit sie 1:1 und gestochen scharf dargestellt wird
    const inputSettings = {
      url: o.url,
      width: video.baseWidth || 1920,
      height: video.baseHeight || 1080,
      css: 'body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }',
      reroute_audio: true,
      shutdown: false,
      restart_when_active: false,
    };
    const inputs = await s.request('GetInputList', { inputKind: 'browser_source' });
    const exists = (inputs.inputs || []).some((i) => i.inputName === sourceName);
    let sceneItemId;
    if (exists) {
      await s.request('SetInputSettings', { inputName: sourceName, inputSettings, overlay: true });
      steps.push(`Quelle „${sourceName}“ aktualisiert`);
      try {
        sceneItemId = (await s.request('GetSceneItemId', { sceneName, sourceName })).sceneItemId;
      } catch {
        sceneItemId = (await s.request('CreateSceneItem', { sceneName, sourceName, sceneItemEnabled: true })).sceneItemId;
        steps.push(`Quelle zur Szene „${sceneName}“ hinzugefügt`);
      }
    } else {
      sceneItemId = (await s.request('CreateInput', { sceneName, inputName: sourceName, inputKind: 'browser_source', inputSettings, sceneItemEnabled: true })).sceneItemId;
      steps.push(`Browser-Quelle „${sourceName}“ angelegt`);
    }
    await s.request('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: true });
    await s.request('SetSceneItemTransform', { sceneName, sceneItemId, sceneItemTransform: { positionX: 0, positionY: 0, scaleX: 1, scaleY: 1, rotation: 0, boundsType: 'OBS_BOUNDS_NONE' } });
    // ganz nach oben (oberste Ebene), damit das Band über allem liegt
    const items = await s.request('GetSceneItemList', { sceneName });
    await s.request('SetSceneItemIndex', { sceneName, sceneItemId, sceneItemIndex: Math.max(0, (items.sceneItems || []).length - 1) });

    // Neue Szene zusätzlich als verschachtelte Szene in andere Szenen einbetten
    if (o.mode === 'new') {
      for (const target of o.embedInto || []) {
        if (target === sceneName || !scenes.includes(target)) continue;
        let id;
        try {
          id = (await s.request('GetSceneItemId', { sceneName: target, sourceName: sceneName })).sceneItemId;
        } catch {
          id = (await s.request('CreateSceneItem', { sceneName: target, sourceName: sceneName, sceneItemEnabled: true })).sceneItemId;
          steps.push(`In Szene „${target}“ eingebettet`);
        }
        const its = await s.request('GetSceneItemList', { sceneName: target });
        await s.request('SetSceneItemIndex', { sceneName: target, sceneItemId: id, sceneItemIndex: Math.max(0, (its.sceneItems || []).length - 1) });
      }
    }
    return { steps, canvas: { width: video.baseWidth, height: video.baseHeight } };
  }, opts);
}
