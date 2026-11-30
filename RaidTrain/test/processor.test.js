import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RaidProcessor } from '../server/raid/processor.js';
import { CaptureManager } from '../server/raid/capture.js';
import { SettingsStore } from '../server/settings.js';
import { assignAvatars, signature } from '../public/shared/avatar-catalog.js';
import { FakeClock, quietLog } from './helpers.js';

function setup() {
  const clock = new FakeClock();
  const settings = new SettingsStore(null);
  const queue = { items: [], enqueue(r) { this.items.push(r); } };
  let proc;
  const capture = new CaptureManager({ now: clock.now, timers: clock, isIgnored: (id, l) => proc.isIgnored(id, l) });
  proc = new RaidProcessor({ settings, capture, queue, getMe: () => ({ id: '42', login: 'me' }), log: quietLog, timers: clock });
  const gather = [];
  proc.on('gather', (g) => gather.push(g));
  return { clock, settings, queue, capture, proc, gather };
}
const raidEv = (over = {}) => ({ eventId: `e${Math.random()}`, ts: 1_700_000_000_000, fromId: '7', fromLogin: 'raider', fromName: 'Raider', toId: '42', viewers: 120, ...over });

test('Eigener ausgehender Raid löst keine Animation aus', () => {
  const { proc, capture } = setup();
  assert.equal(proc.handleRaid(raidEv({ fromId: '42', toId: '99' })), null);
  assert.equal(capture.list().length, 0);
});

test('Eingehender Raid: Erfassung, Live-Bahnhof und Übergabe an die Warteschlange', () => {
  const { proc, queue, clock, gather } = setup();
  const t0 = clock.t;
  const r = proc.handleRaid(raidEv({ ts: t0 }));
  assert.ok(r);
  proc.handleChat({ broadcasterId: '42', userId: 'a', login: 'a', name: 'A', ts: t0 + 1000 });
  proc.handleChat({ broadcasterId: '42', userId: 'a', login: 'a', name: 'A', ts: t0 + 2000 });
  proc.handleChat({ broadcasterId: '42', userId: 'b', login: 'b', name: 'B', ts: t0 + 3000 });
  proc.handleChat({ broadcasterId: '42', userId: '42', login: 'me', name: 'Me', ts: t0 + 3500 }); // Streamer selbst
  proc.handleChat({ broadcasterId: '999', userId: 'c', login: 'c', name: 'C', ts: t0 + 4000 }); // fremder Chat
  assert.equal(gather[0].type, 'gather-start');
  assert.equal(gather.filter((g) => g.type === 'gather-join').length, 2);
  clock.advance(32_000);
  assert.equal(queue.items.length, 1);
  const pkg = queue.items[0];
  assert.deepEqual(pkg.participants.map((p) => p.id), ['a', 'b']);
  // Avatar aus der Live-Phase bleibt erhalten
  const joinA = gather.find((g) => g.type === 'gather-join' && g.participant.id === 'a');
  assert.deepEqual(pkg.participants[0].avatar, joinA.participant.avatar);
  assert.ok(pkg.leader.avatar.headwear === 'driverCap');
});

test('Doppeltes Raid-Ereignis wird nur einmal verarbeitet', () => {
  const { proc, capture } = setup();
  const ev = raidEv({ eventId: 'same' });
  assert.ok(proc.handleRaid(ev));
  assert.equal(proc.handleRaid(ev), null);
  assert.equal(capture.list().length, 1);
});

test('Test-Raid direkt mit 100 Teilnehmern', () => {
  const { proc, queue } = setup();
  proc.simulateRaid({ count: 100, mode: 'direct' });
  assert.equal(queue.items[0].participants.length, 100);
  assert.ok(queue.items[0].test);
});

test('Test-Raid mit Erfassung zählt Mehrfachschreiber einmal, Nachzügler nicht', () => {
  const { proc, queue, clock } = setup();
  proc.simulateRaid({ count: 10, mode: 'capture', windowSeconds: 5 });
  clock.advance(8000);
  assert.equal(queue.items[0].participants.length, 10);
  assert.ok(!queue.items[0].participants.some((p) => p.id === 'testuser-late'));
});

test('Avatare innerhalb eines Raids sind einzigartig – auch bei 300 Teilnehmern', () => {
  const list = assignAvatars(Array.from({ length: 300 }, (_, i) => ({ id: String(i) })), 7);
  const sigs = new Set(list.map((p) => signature(p.avatar)));
  assert.equal(sigs.size, 300);
});

test('Deaktivierte Animation: Raid wird erfasst, aber nicht abgespielt', () => {
  const { proc, queue, clock, settings, gather } = setup();
  settings.update({ animation: { enabled: false } });
  proc.handleRaid(raidEv({ ts: clock.t }));
  clock.advance(32_000);
  assert.equal(queue.items.length, 0);
  assert.equal(gather.length, 0);
  assert.equal(proc.history.length, 1);
});

test('Land und Fahrzeug werden je Raid festgelegt; Durchsage nur beim Zug', async () => {
  const { proc, queue, clock, gather, settings } = setup();
  const said = [];
  proc.announce = async (name) => { said.push(name); return '/tts/x.wav'; };
  settings.update({ animation: { country: 'AT', vehicle: 'bus' } });
  proc.handleRaid(raidEv({ ts: clock.t }));
  assert.deepEqual(gather[0].raid.scene, { country: 'AT', vehicle: 'bus' });
  clock.advance(32_000);
  assert.equal(queue.items.length, 1);
  assert.deepEqual(queue.items[0].scene, { country: 'AT', vehicle: 'bus' });
  assert.equal(said.length, 0);
  settings.update({ animation: { country: 'DE', vehicle: 'train' } });
  proc.handleRaid(raidEv({ ts: clock.t }));
  assert.equal(said.length, 1);
});
