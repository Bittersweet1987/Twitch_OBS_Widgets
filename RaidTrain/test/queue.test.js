import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PlaybackQueue } from '../server/raid/queue.js';
import { FakeClock, quietLog } from './helpers.js';

function overlay(id, role = 'overlay') {
  return { id, meta: { role }, sent: [], send(m) { this.sent.push(m); } };
}
const raid = (id, n = 3) => ({ id, leader: { name: id }, participants: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}` })) });

test('Wartet ohne Browser-Quelle und spielt nach Verbindung ab', () => {
  const clock = new FakeClock();
  let overlays = [];
  const q = new PlaybackQueue({ getOverlays: () => overlays, timers: clock, now: clock.now, log: quietLog });
  q.enqueue(raid('A'));
  assert.equal(q.current, null);
  const o = overlay('o1');
  overlays = [o];
  q.onOverlayConnected(o);
  assert.equal(o.sent[0].type, 'play');
  assert.equal(o.sent[0].raid.id, 'A');
});

test('Raids werden nacheinander abgespielt, Ende per done-Bestätigung', () => {
  const clock = new FakeClock();
  const o = overlay('o1');
  const q = new PlaybackQueue({ getOverlays: () => [o], timers: clock, now: clock.now, log: quietLog });
  q.enqueue(raid('A'));
  q.enqueue(raid('B'));
  assert.equal(q.current.raid.id, 'A');
  q.onStarted('o1', 'A', 20_000);
  q.onDone('o1', 'B'); // falsche ID ignorieren
  assert.equal(q.current.raid.id, 'A');
  q.onDone('o1', 'A');
  clock.advance(1000);
  assert.equal(q.current.raid.id, 'B');
});

test('Sicherheits-Zeitüberschreitung verhindert Hängenbleiben', () => {
  const clock = new FakeClock();
  const o = overlay('o1');
  const q = new PlaybackQueue({ getOverlays: () => [o], timers: clock, now: clock.now, log: quietLog });
  q.enqueue(raid('A'));
  q.enqueue(raid('B'));
  q.onStarted('o1', 'A', 10_000);
  clock.advance(26_000);
  assert.equal(q.current.raid.id, 'B');
});

test('Browser-Quelle neu geladen: laufender Raid wird nicht verloren', () => {
  const clock = new FakeClock();
  let overlays = [overlay('o1')];
  const q = new PlaybackQueue({ getOverlays: () => overlays, timers: clock, now: clock.now, log: quietLog });
  q.enqueue(raid('A'));
  overlays = [];
  q.onOverlayGone('o1');
  assert.equal(q.current, null);
  assert.equal(q.items[0].id, 'A');
  const o2 = overlay('o2');
  overlays = [o2];
  q.onOverlayConnected(o2);
  assert.equal(o2.sent.at(-1).raid.id, 'A');
});

test('Warteschlange wird gespeichert und nach Neustart fortgesetzt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raidtrain-q-'));
  const file = path.join(dir, 'queue.json');
  const clock = new FakeClock();
  const q = new PlaybackQueue({ file, getOverlays: () => [], timers: clock, now: clock.now, log: quietLog });
  q.enqueue(raid('A'));
  q.enqueue(raid('B'));
  const q2 = new PlaybackQueue({ file, getOverlays: () => [], timers: clock, now: clock.now, log: quietLog });
  assert.deepEqual(q2.items.map((r) => r.id), ['A', 'B']);
  fs.rmSync(dir, { recursive: true, force: true });
});
