// Länder (Kulisse) und Fahrzeuge. Gemeinsam für Server, Overlay und Einstellungsseite.

export const COUNTRIES = [
  { id: 'DE', name: 'Deutschland' },
  { id: 'AT', name: 'Österreich' },
  { id: 'CH', name: 'Schweiz' },
  { id: 'TH', name: 'Thailand' },
];

export const VEHICLES = [
  { id: 'train', name: 'Zug', countries: ['DE', 'AT', 'CH', 'TH'] },
  { id: 'bus', name: 'Bus', countries: ['DE', 'AT', 'CH', 'TH'] },
  { id: 'motorbike', name: 'Motorrad', countries: ['DE', 'AT', 'CH', 'TH'] },
  { id: 'tuktuk', name: 'Tuk-Tuk', countries: ['TH'] },
  { id: 'saleng', name: 'Saleng', countries: ['TH'] },
];

export const COUNTRY_IDS = COUNTRIES.map((c) => c.id);
export const VEHICLE_IDS = VEHICLES.map((v) => v.id);

export function vehicleAllowed(vehicle, country) {
  return !!VEHICLES.find((v) => v.id === vehicle)?.countries.includes(country);
}

/** Alle gültigen Kombinationen. */
export function allScenes() {
  const out = [];
  for (const v of VEHICLES) for (const c of v.countries) out.push({ country: c, vehicle: v.id });
  return out;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

/**
 * Wählt Land und Fahrzeug für einen Raid. country/vehicle dürfen 'random' sein.
 * Ungültige Kombinationen (z. B. Tuk-Tuk in der Schweiz) werden auf ein passendes Fahrzeug korrigiert.
 */
export function resolveScene(country = 'TH', vehicle = 'train') {
  const cOk = COUNTRY_IDS.includes(country);
  const vOk = VEHICLE_IDS.includes(vehicle);
  if (!cOk && !vOk) return pick(allScenes());
  if (!cOk) {
    const v = VEHICLES.find((x) => x.id === vehicle);
    return { country: pick(v.countries), vehicle };
  }
  if (!vOk) return { country, vehicle: pick(VEHICLES.filter((v) => v.countries.includes(country))).id };
  return vehicleAllowed(vehicle, country) ? { country, vehicle } : { country, vehicle: 'train' };
}
