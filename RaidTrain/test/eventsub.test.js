import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventSubClient } from '../server/twitch/eventsub.js';
import { FakeClock, quietLog } from './helpers.js';

class FakeWS {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.closed = false;
    FakeWS.instances.push(this);
  }
  close() { this.closed = true; }
  emit(obj) { return this.onmessage({ data: JSON.stringify(obj) }); }
  drop(code = 1006) { this.onclose({ code, reason: '' }); }
}

const welcome = (id = 's1') => ({ metadata: { message_id: `w-${id}`, message_type: 'session_welcome' }, payload: { session: { id, keepalive_timeout_seconds: 10 } } });
let n = 0;
const note = (type, event, mid = `m${++n}`) => ({
  metadata: { message_id: mid, message_type: 'notification', subscription_type: type, message_timestamp: new Date(1_700_000_000_000).toISOString() },
  payload: { subscription: { type }, event },
});

function setup() {
  FakeWS.instances = [];
  const clock = new FakeClock();
  const subs = [];
  const helix = { createSubscription: async (type, version, condition, sessionId) => { subs.push({ type, condition, sessionId }); } };
  const es = new EventSubClient({ helix, getUser: () => ({ id: '42' }), WebSocketImpl: FakeWS, log: quietLog, timers: clock });
  return { es, subs, clock };
}

test('Abonniert nur eingehende Raids und den eigenen Chat', async () => {
  const { es, subs } = setup();
  es.start();
  await FakeWS.instances[0].emit(welcome());
  assert.equal(es.state, 'connected');
  assert.deepEqual(subs.map((s) => s.type), ['channel.raid', 'channel.chat.message']);
  assert.deepEqual(subs[0].condition, { to_broadcaster_user_id: '42' });
  assert.deepEqual(subs[1].condition, { broadcaster_user_id: '42', user_id: '42' });
  assert.equal(subs[0].sessionId, 's1');
});

test('Benachrichtigungen werden umgesetzt, doppelte message_id ignoriert', async () => {
  const { es } = setup();
  const raids = [];
  const chats = [];
  es.on('raid', (r) => raids.push(r));
  es.on('chat', (c) => chats.push(c));
  es.start();
  const ws = FakeWS.instances[0];
  await ws.emit(welcome());
  const r = note('channel.raid', { from_broadcaster_user_id: '7', from_broadcaster_user_login: 'x', from_broadcaster_user_name: 'X', to_broadcaster_user_id: '42', viewers: 120 }, 'dup');
  await ws.emit(r);
  await ws.emit(r);
  await ws.emit(note('channel.chat.message', { broadcaster_user_id: '42', chatter_user_id: '9', chatter_user_login: 'nine', chatter_user_name: 'Nine', message: { text: 'hi' } }));
  assert.equal(raids.length, 1);
  assert.equal(raids[0].viewers, 120);
  assert.equal(raids[0].toId, '42');
  assert.equal(chats[0].userId, '9');
});

test('Verbindungsabbruch wird erkannt und neu verbunden', async () => {
  const { es, clock } = setup();
  es.start();
  await FakeWS.instances[0].emit(welcome());
  FakeWS.instances[0].drop(4006);
  assert.equal(es.state, 'reconnecting');
  clock.advance(1500);
  assert.equal(FakeWS.instances.length, 2);
  await FakeWS.instances[1].emit(welcome('s2'));
  assert.equal(es.state, 'connected');
});

test('Fehlender Keepalive löst Wiederverbindung aus', async () => {
  const { es, clock } = setup();
  es.start();
  await FakeWS.instances[0].emit(welcome());
  clock.advance(20_500); // 10 s Keepalive + 10 s Puffer (Wiederholung erst 1 s später)
  assert.equal(es.state, 'reconnecting');
  assert.ok(FakeWS.instances[0].closed);
});

test('session_reconnect übernimmt Abos ohne neu zu abonnieren', async () => {
  const { es, subs } = setup();
  es.start();
  const old = FakeWS.instances[0];
  await old.emit(welcome());
  await old.emit({ metadata: { message_id: 'rc', message_type: 'session_reconnect' }, payload: { session: { reconnect_url: 'wss://example/reconnect' } } });
  const fresh = FakeWS.instances[1];
  assert.equal(fresh.url, 'wss://example/reconnect');
  await fresh.emit(welcome('s2'));
  assert.ok(old.closed);
  assert.equal(subs.length, 2);
  assert.equal(es.state, 'connected');
});
