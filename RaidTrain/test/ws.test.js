import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameParser, encodeClientFrame, acceptKey } from '../server/ws.js';

test('Handshake-Schlüssel nach RFC 6455', () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('Maskierte Frames aller Längenklassen werden korrekt gelesen', () => {
  for (const len of [5, 200, 70_000]) {
    const text = 'x'.repeat(len);
    const p = new FrameParser();
    const buf = encodeClientFrame(0x1, text);
    // in Stücken zustellen
    const frames = [...p.push(buf.subarray(0, 3)), ...p.push(buf.subarray(3))];
    assert.equal(frames.length, 1);
    assert.equal(frames[0].payload.toString(), text);
    assert.ok(frames[0].masked);
  }
});
