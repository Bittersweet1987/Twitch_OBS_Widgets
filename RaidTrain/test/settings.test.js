import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SettingsStore } from '../server/settings.js';

test('Test-Raid-Werte werden gespeichert und überstehen einen Neustart (Update)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raidtrain-s-'));
  const file = path.join(dir, 'settings.json');
  const a = new SettingsStore(file);
  assert.deepEqual(a.get().test, { count: 10, leaderName: 'Testraider', mode: 'capture', windowSeconds: 15 });
  a.update({ test: { count: 50, leaderName: 'MaschuTV', mode: 'direct', windowSeconds: 25 } });
  const b = new SettingsStore(file); // wie nach dem Neustart
  assert.deepEqual(b.get().test, { count: 50, leaderName: 'MaschuTV', mode: 'direct', windowSeconds: 25 });
  b.update({ animation: { speed: 0.9 } }); // andere Änderungen lassen die Test-Werte in Ruhe
  assert.equal(new SettingsStore(file).get().test.count, 50);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Ungültige Test-Werte werden begrenzt', () => {
  const s = new SettingsStore(null);
  s.update({ test: { count: 9999, leaderName: 'Böse<script>', mode: 'x', windowSeconds: 1 } });
  assert.equal(s.get().test.count, 500);
  assert.equal(s.get().test.leaderName, 'Bsescript');
  assert.equal(s.get().test.mode, 'capture');
  assert.equal(s.get().test.windowSeconds, 3);
});
