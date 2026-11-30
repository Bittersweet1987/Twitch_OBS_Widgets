// OBS-Einrichtung gegen ein simuliertes obs-websocket v5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obsAuth, obsInfo, obsSetup } from '../server/obs.js';

function fakeObs({ password = '', scenes = ['Live', 'Pause'] } = {}) {
  const state = { scenes: [...scenes], items: Object.fromEntries(scenes.map((s) => [s, []])), inputs: {}, calls: [] };
  const salt = 'c2FsdA==';
  const challenge = 'Y2hhbGxlbmdl';
  let nextId = 1;
  class WS {
    constructor() {
      setTimeout(() => this.onmessage({ data: JSON.stringify({ op: 0, d: password ? { authentication: { salt, challenge } } : {} }) }), 1);
    }
    send(raw) {
      const m = JSON.parse(raw);
      const reply = (d) => setTimeout(() => this.onmessage({ data: JSON.stringify(d) }), 1);
      if (m.op === 1) {
        if (password && m.d.authentication !== obsAuth(password, salt, challenge)) { setTimeout(() => this.onclose({ code: 4009 }), 1); return; }
        reply({ op: 2, d: {} });
        return;
      }
      const { requestType: t, requestId, requestData: r } = m.d;
      state.calls.push(t);
      const ok = (responseData = {}) => reply({ op: 7, d: { requestId, requestStatus: { result: true, code: 100 }, responseData } });
      const fail = (code) => reply({ op: 7, d: { requestId, requestStatus: { result: false, code } } });
      switch (t) {
        case 'GetVersion': return ok({ obsVersion: '31.0.0', obsWebSocketVersion: '5.5.0' });
        case 'GetSceneList': return ok({ scenes: [...state.scenes].reverse().map((sceneName) => ({ sceneName })), currentProgramSceneName: 'Live' });
        case 'GetVideoSettings': return ok({ baseWidth: 2560, baseHeight: 1440 });
        case 'CreateScene': state.scenes.push(r.sceneName); state.items[r.sceneName] = []; return ok();
        case 'GetInputList': return ok({ inputs: Object.keys(state.inputs).map((inputName) => ({ inputName })) });
        case 'CreateInput': {
          state.inputs[r.inputName] = r.inputSettings;
          const id = nextId++;
          state.items[r.sceneName].push({ id, source: r.inputName });
          return ok({ sceneItemId: id });
        }
        case 'SetInputSettings': state.inputs[r.inputName] = { ...state.inputs[r.inputName], ...r.inputSettings }; return ok();
        case 'GetSceneItemId': {
          const it = state.items[r.sceneName]?.find((i) => i.source === r.sourceName);
          return it ? ok({ sceneItemId: it.id }) : fail(600);
        }
        case 'CreateSceneItem': { const id = nextId++; state.items[r.sceneName].push({ id, source: r.sourceName }); return ok({ sceneItemId: id }); }
        case 'GetSceneItemList': return ok({ sceneItems: state.items[r.sceneName].map((i) => ({ sceneItemId: i.id })) });
        default: return ok();
      }
    }
    close() {}
  }
  return { WS, state };
}

test('Verbindungstest mit Passwort liefert Szenen in OBS-Reihenfolge', async () => {
  const { WS } = fakeObs({ password: 'geheim' });
  const info = await obsInfo({ host: 'x', port: 1, password: 'geheim' }, { WebSocketImpl: WS });
  assert.deepEqual(info.scenes, ['Live', 'Pause']);
  assert.equal(info.canvas.width, 2560);
});

test('Falsches Passwort wird verständlich gemeldet', async () => {
  const { WS } = fakeObs({ password: 'geheim' });
  await assert.rejects(() => obsInfo({ host: 'x', port: 1, password: 'falsch' }, { WebSocketImpl: WS }), /Passwort ist falsch/);
});

test('Neue Szene: Szene samt Browser-Quelle in Canvas-Größe, ohne Duplikate beim Wiederholen', async () => {
  const { WS, state } = fakeObs();
  const cfg = { host: 'x', port: 1 };
  const o = { mode: 'new', sceneName: 'Raid Train', sourceName: 'Raid Train', url: 'http://localhost:4580/overlay' };
  const res = await obsSetup(cfg, o, { WebSocketImpl: WS });
  assert.ok(state.scenes.includes('Raid Train'));
  assert.equal(state.inputs['Raid Train'].url, 'http://localhost:4580/overlay');
  assert.equal(state.inputs['Raid Train'].width, 2560);
  assert.deepEqual(res.scenes, ['Raid Train']);
  assert.ok(!state.items.Live.length, 'bestehende Szenen bleiben unberührt');
  await obsSetup(cfg, o, { WebSocketImpl: WS });
  assert.equal(state.items['Raid Train'].length, 1);
});

test('Bestehende Szenen: eine Quelle, in mehrere Szenen eingefügt', async () => {
  const { WS, state } = fakeObs({ scenes: ['Live', 'Pause', 'Just Chatting'] });
  const res = await obsSetup({ host: 'x', port: 1 }, { mode: 'existing', scenes: ['Live', 'Just Chatting'], sourceName: 'Raid Train', url: 'u' }, { WebSocketImpl: WS });
  assert.equal(Object.keys(state.inputs).length, 1);
  assert.ok(state.items.Live.some((i) => i.source === 'Raid Train'));
  assert.ok(state.items['Just Chatting'].some((i) => i.source === 'Raid Train'));
  assert.ok(!state.items.Pause.length);
  assert.ok(!state.scenes.includes('Raid Train'));
  assert.deepEqual(res.scenes, ['Live', 'Just Chatting']);
});

test('Bestehende Szenen: leere Auswahl und unbekannte Szene werden abgelehnt', async () => {
  const { WS } = fakeObs();
  await assert.rejects(() => obsSetup({ host: 'x', port: 1 }, { mode: 'existing', scenes: [], sourceName: 'R', url: 'u' }, { WebSocketImpl: WS }), /mindestens eine Szene/);
  await assert.rejects(() => obsSetup({ host: 'x', port: 1 }, { mode: 'existing', scenes: ['Gibtsnicht'], sourceName: 'R', url: 'u' }, { WebSocketImpl: WS }), /gibt es in OBS nicht/);
});
