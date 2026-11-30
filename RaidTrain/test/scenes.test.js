import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveScene, allScenes, vehicleAllowed, COUNTRY_IDS, VEHICLE_IDS } from '../public/shared/scenes.js';
import { makeVehicle, layoutVehicle } from '../public/overlay/vehicles.js';
import { sanitizeSettings, DEFAULT_SETTINGS } from '../server/settings.js';

test('Land/Fahrzeug: gültige Kombinationen, Zufall und Korrektur', () => {
  assert.deepEqual(resolveScene('DE', 'bus'), { country: 'DE', vehicle: 'bus' });
  assert.deepEqual(resolveScene('CH', 'tuktuk'), { country: 'CH', vehicle: 'train' }); // Tuk-Tuk nur in Thailand
  for (let i = 0; i < 50; i++) {
    const a = resolveScene('random', 'random');
    assert.ok(vehicleAllowed(a.vehicle, a.country), JSON.stringify(a));
    assert.equal(resolveScene('random', 'saleng').country, 'TH');
    const b = resolveScene('AT', 'random');
    assert.equal(b.country, 'AT');
    assert.ok(['train', 'bus', 'motorbike'].includes(b.vehicle));
  }
  assert.equal(allScenes().length, 14);
});

test('Jedes Fahrzeug hat genug Sitzplätze und eine Front-Einheit mit Fahrer', () => {
  for (const { country, vehicle } of allScenes()) {
    const V = makeVehicle(vehicle, country);
    for (const n of [0, 1, 2, 3, 5, 7, 13, 50]) {
      const L = layoutVehicle(V, n);
      assert.ok(L.seats.length >= n, `${vehicle}/${country} n=${n}`);
      assert.ok(L.units[0].driver, `${vehicle}/${country}: Raidleader fährt die erste Einheit`);
      // Sitzplätze sind von vorne nach hinten sortiert (Einsteigen und Auffüllen der Reihe nach)
      for (let i = 1; i < L.seats.length; i++) assert.ok(L.seats[i].x > L.seats[i - 1].x);
      assert.ok(L.len > 0);
    }
  }
});

test('Einstellungen: Land und Fahrzeug werden geprüft', () => {
  const s = sanitizeSettings({ animation: { country: 'CH', vehicle: 'bus' } }, DEFAULT_SETTINGS);
  assert.equal(s.animation.country, 'CH');
  assert.equal(s.animation.vehicle, 'bus');
  const r = sanitizeSettings({ animation: { country: 'random', vehicle: 'random' } }, DEFAULT_SETTINGS);
  assert.equal(r.animation.country, 'random');
  const bad = sanitizeSettings({ animation: { country: 'XX', vehicle: 'ufo' } }, DEFAULT_SETTINGS);
  assert.equal(bad.animation.country, 'TH');
  assert.equal(bad.animation.vehicle, 'train');
  assert.ok(COUNTRY_IDS.includes(DEFAULT_SETTINGS.animation.country));
  assert.ok(VEHICLE_IDS.includes(DEFAULT_SETTINGS.animation.vehicle));
});
