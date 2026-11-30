// Integrationstest: echter Server, echte WebSocket-Verbindung als Browser-Quelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

function nextMessage(ws, type, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(new Error(`Timeout: ${type}`)), timeout);
    const on = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === type) { clearTimeout(tm); ws.removeEventListener('message', on); resolve(msg); }
    };
    ws.addEventListener('message', on);
  });
}
const post = (base, p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RaidTrain': '1' }, body: JSON.stringify(body || {}) }).then((r) => r.json());

test('Test-Raid läuft komplett über Browser-Quelle, Neuladen der Quelle wird verkraftet', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raidtrain-app-'));
  const app = createApp({ dataDir: dir, port: 0, quiet: true });
  const port = await app.listen();
  const base = `http://localhost:${port}`;
  try {
    // Schreibende API ohne Header wird abgelehnt (CSRF-Schutz)
    const denied = await fetch(`${base}/api/test-raid`, { method: 'POST', body: '{}' });
    assert.equal(denied.status, 403);

    const ws = new WebSocket(`ws://localhost:${port}/ws?role=overlay`);
    await nextMessage(ws, 'hello');

    // Direkter Test-Raid mit 5 Teilnehmern
    const playP = nextMessage(ws, 'play');
    await post(base, '/api/test-raid', { count: 5, mode: 'direct', leaderName: 'Tester' });
    const play = await playP;
    assert.equal(play.raid.participants.length, 5);
    assert.equal(play.raid.leader.name, 'Tester');
    ws.send(JSON.stringify({ type: 'started', id: play.raid.id, duration: 20000 }));
    ws.send(JSON.stringify({ type: 'done', id: play.raid.id }));
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(app.queue.current, null);

    // Test-Raid mit Erfassung: Live-Ereignisse; Quelle wird mittendrin neu geladen
    const startP = nextMessage(ws, 'gather-start');
    await post(base, '/api/test-raid', { count: 4, mode: 'capture', windowSeconds: 3 });
    const gs = await startP;
    assert.ok(gs.remainingMs > 0);
    await nextMessage(ws, 'gather-join');
    ws.close();
    const ws2 = new WebSocket(`ws://localhost:${port}/ws?role=overlay`);
    const sync = await nextMessage(ws2, 'gather-sync');
    assert.equal(sync.raid.id, gs.raid.id);
    const play2 = await nextMessage(ws2, 'play', 10000);
    assert.equal(play2.raid.id, gs.raid.id);
    assert.equal(play2.raid.participants.length, 4);
    ws2.close();
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
