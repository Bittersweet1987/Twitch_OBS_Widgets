import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CaptureManager } from '../server/raid/capture.js';
import { FakeClock } from './helpers.js';

function setup(opts = {}) {
  const clock = new FakeClock();
  const cm = new CaptureManager({ now: clock.now, timers: clock, graceMs: 1000, ...opts });
  const done = [];
  cm.on('complete', (r) => done.push(r));
  return { clock, cm, done };
}
const leader = { id: 'L1', login: 'leader', name: 'Leader' };
const chat = (userId, ts, extra = {}) => ({ userId, login: `u${userId}`, name: `U${userId}`, ts, ...extra });

test('Raid mit 0 aktiven Chattern liefert leere Teilnehmerliste', () => {
  const { clock, cm, done } = setup();
  cm.start({ id: 'r1', leader, viewers: 120, ts: clock.t }, 30);
  clock.advance(31_000);
  assert.equal(done.length, 1);
  assert.equal(done[0].participants.length, 0);
  assert.equal(done[0].viewers, 120);
});

test('Mehrere Nachrichten eines Nutzers zählen nur einmal, zwei Nutzer zählen doppelt', () => {
  const { clock, cm, done } = setup();
  const t0 = clock.t;
  cm.start({ id: 'r1', leader, viewers: 120, ts: t0 }, 30);
  cm.onChat(chat('a', t0 + 1000));
  cm.onChat(chat('a', t0 + 2000));
  cm.onChat(chat('a', t0 + 3000, { name: 'Umbenannt' }));
  cm.onChat(chat('b', t0 + 4000));
  clock.advance(31_000);
  assert.deepEqual(done[0].participants.map((p) => p.id), ['a', 'b']);
});

test('Nachricht nach Ablauf des Zeitfensters wird nicht berücksichtigt', () => {
  const { clock, cm, done } = setup();
  const t0 = clock.t;
  cm.start({ id: 'r1', leader, viewers: 5, ts: t0 }, 30);
  cm.onChat(chat('a', t0 + 29_900));
  cm.onChat(chat('late', t0 + 30_500)); // verspätet zugestellt, aber Zeitstempel nach dem Fenster
  clock.advance(31_000);
  assert.deepEqual(done[0].participants.map((p) => p.id), ['a']);
  assert.equal(done[0].stats.late, 1);
});

test('Der Raidleader selbst und ignorierte Nutzer zählen nicht', () => {
  const { clock, cm, done } = setup({ isIgnored: (id, login) => login === 'nightbot' });
  const t0 = clock.t;
  cm.start({ id: 'r1', leader, viewers: 5, ts: t0 }, 30);
  cm.onChat({ userId: 'L1', login: 'leader', ts: t0 + 100 });
  cm.onChat({ userId: 'bot', login: 'nightbot', ts: t0 + 200 });
  cm.onChat(chat('x', t0 + 300));
  clock.advance(31_000);
  assert.deepEqual(done[0].participants.map((p) => p.id), ['x']);
});

test('Zweiter Raid während der Erfassung: keine Vermischung, keine Doppelzählung', () => {
  const { clock, cm, done } = setup();
  const t0 = clock.t;
  cm.start({ id: 'A', leader, viewers: 10, ts: t0 }, 30);
  cm.onChat(chat('a1', t0 + 1000));
  cm.onChat(chat('a2', t0 + 2000));
  clock.advance(10_000);
  cm.start({ id: 'B', leader: { id: 'L2', login: 'l2', name: 'L2' }, viewers: 20, ts: t0 + 10_000 }, 30);
  cm.onChat(chat('a1', t0 + 11_000)); // gehört schon zu A
  cm.onChat(chat('b1', t0 + 12_000)); // neu -> neuester Raid B
  cm.onChat(chat('b2', t0 + 35_000)); // nur noch B offen
  clock.advance(40_000);
  const A = done.find((r) => r.id === 'A');
  const B = done.find((r) => r.id === 'B');
  assert.deepEqual(A.participants.map((p) => p.id), ['a1', 'a2']);
  assert.deepEqual(B.participants.map((p) => p.id), ['b1', 'b2']);
});

test('Wiederherstellung nach Neustart schließt abgelaufene Erfassungen ab', () => {
  const { clock, cm } = setup();
  cm.start({ id: 'r1', leader, viewers: 1, ts: clock.t }, 30);
  cm.onChat(chat('a', clock.t + 10));
  const snap = cm.snapshot();
  const fresh = setup();
  fresh.clock.t = clock.t + 60_000;
  fresh.cm.restore(snap);
  fresh.clock.advance(2000);
  assert.equal(fresh.done.length, 1);
  assert.deepEqual(fresh.done[0].participants.map((p) => p.id), ['a']);
});
