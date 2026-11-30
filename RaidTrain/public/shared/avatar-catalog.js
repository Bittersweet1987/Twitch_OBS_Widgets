// Avatar-Katalog: Merkmale, handgestaltete Charaktere ("Presets") und die Zuordnung zu Teilnehmern.
// Wird sowohl vom Server (Zuordnung) als auch vom Overlay (Darstellung) verwendet.

export const SKIN = ['#fde3cf', '#f7d0ab', '#ecb98f', '#d9a070', '#bb7d50', '#93603d', '#6c432b'];

export const HAIR_COLORS = {
  black: '#2b2427', espresso: '#4b3026', brown: '#7b4b2c', chestnut: '#9b5b31', auburn: '#a8462d',
  ginger: '#d9772f', blonde: '#ebc86d', platinum: '#f1e8cf', grey: '#aaa5a1', white: '#f4f2ed',
  pink: '#f08db5', teal: '#3db7a6', purple: '#8c63c9', blue: '#4f7fd8', mint: '#8fd6b4',
};

export const CLOTH = {
  red: '#d9483b', coral: '#f07c5f', orange: '#f29b38', mustard: '#e6b53d', lime: '#9cc94a',
  green: '#3f9a5c', teal: '#2f9e9a', sky: '#5bb3e6', blue: '#3f6fc4', navy: '#2d3e6e',
  purple: '#8a5cc2', pink: '#ee86ae', magenta: '#c64b8c', cream: '#f4ead2', white: '#fafaf6',
  grey: '#8f949c', charcoal: '#3f4148', brown: '#8a5a3c', khaki: '#c2ad7c', denim: '#4f6f9f',
  saffron: '#f2a531', black: '#2a2a30', mint: '#8fd6b4',
};

export const BODIES = ['slim', 'regular', 'round', 'tall', 'kid', 'stocky'];
export const HAIR_STYLES = ['short', 'spiky', 'bob', 'long', 'ponytail', 'bun', 'afro', 'mohawk', 'curly', 'sidepart', 'bald', 'pigtails', 'buzz', 'wavy', 'topknot', 'quiff'];
export const HEADWEAR = ['none', 'cap', 'capBack', 'bucket', 'straw', 'ngob', 'beanie', 'headband', 'flower', 'bandana', 'visor', 'helmet', 'beret', 'catEars', 'headphones', 'garland'];
export const TOPS = ['tshirt', 'hawaiian', 'tank', 'hoodie', 'polo', 'dress', 'stripes', 'jacket', 'shirt', 'sweater', 'overalls', 'jersey'];
export const BOTTOMS = ['shorts', 'jeans', 'elephant', 'skirt', 'pants', 'muaythai'];
export const SHOES = ['flipflops', 'sneakers', 'boots', 'sandals'];
export const EYES = ['dot', 'happy', 'big', 'sleepy', 'wink', 'star'];
export const MOUTHS = ['smile', 'grin', 'open', 'tongue', 'smirk', 'o', 'cat'];
export const FACIAL = ['none', 'moustache', 'beard', 'stubble', 'goatee'];
export const GLASSES = ['none', 'round', 'square', 'sun', 'heart', 'nerd'];
export const ACCESSORIES = ['none', 'backpack', 'suitcase', 'duffel', 'camera', 'bubbletea', 'coconut', 'fan', 'umbrella', 'selfiestick', 'guitar', 'plushElephant', 'icecream', 'phone', 'map', 'durian', 'flag', 'skewer'];

const H = HAIR_COLORS;
const C = CLOTH;

/**
 * Handgestaltete Charaktere. Jeder hat eine eigene Silhouette und Persönlichkeit.
 * Nicht angegebene Felder werden mit Standardwerten ergänzt.
 */
export const PRESETS = [
  { key: 'backpacker', label: 'Rucksacktourist', body: 'tall', skin: 0, hair: 'sidepart', hairColor: H.blonde, headwear: 'bucket', headwearColor: C.khaki, top: 'tank', topColor: C.sky, bottom: 'elephant', bottomColor: C.purple, shoes: 'sandals', eyes: 'happy', mouth: 'grin', accessory: 'backpack', accColor: C.orange, cheeks: true },
  { key: 'grandma', label: 'Oma mit Fächer', body: 'round', skin: 3, hair: 'bun', hairColor: H.grey, top: 'dress', topColor: C.magenta, bottom: 'skirt', bottomColor: C.magenta, shoes: 'sandals', eyes: 'happy', mouth: 'smile', glasses: 'round', accessory: 'fan', accColor: C.red, cheeks: true },
  { key: 'farmer', label: 'Reisbauer', body: 'stocky', skin: 4, hair: 'buzz', hairColor: H.black, headwear: 'ngob', top: 'shirt', topColor: C.denim, bottom: 'pants', bottomColor: C.charcoal, shoes: 'boots', eyes: 'dot', mouth: 'smile', facial: 'moustache', accessory: 'flag', accColor: C.green },
  { key: 'boxer', label: 'Muay-Thai-Kämpfer', body: 'stocky', skin: 3, hair: 'buzz', hairColor: H.black, headwear: 'garland', top: 'tank', topColor: C.white, bottom: 'muaythai', bottomColor: C.red, shoes: 'sandals', eyes: 'dot', mouth: 'smirk', accessory: 'none' },
  { key: 'bubbletea', label: 'Bubble-Tea-Fan', body: 'slim', skin: 1, hair: 'pigtails', hairColor: H.pink, headwear: 'none', top: 'hoodie', topColor: C.cream, bottom: 'skirt', bottomColor: C.navy, shoes: 'sneakers', eyes: 'big', mouth: 'cat', accessory: 'bubbletea', accColor: C.saffron, cheeks: true },
  { key: 'influencer', label: 'Influencerin', body: 'slim', skin: 2, hair: 'long', hairColor: H.espresso, headwear: 'none', top: 'dress', topColor: C.coral, bottom: 'skirt', bottomColor: C.coral, shoes: 'sandals', eyes: 'wink', mouth: 'open', glasses: 'heart', accessory: 'selfiestick', accColor: C.charcoal, cheeks: true },
  { key: 'tuktuk', label: 'Tuk-Tuk-Fahrer', body: 'regular', skin: 5, hair: 'short', hairColor: H.black, headwear: 'capBack', headwearColor: C.green, top: 'hawaiian', topColor: C.orange, bottom: 'shorts', bottomColor: C.khaki, shoes: 'flipflops', eyes: 'happy', mouth: 'grin', glasses: 'sun', accessory: 'none' },
  { key: 'streetchef', label: 'Garküchen-Chefin', body: 'round', skin: 2, hair: 'bun', hairColor: H.black, headwear: 'bandana', headwearColor: C.red, top: 'tshirt', topColor: C.white, bottom: 'pants', bottomColor: C.charcoal, shoes: 'flipflops', eyes: 'happy', mouth: 'grin', accessory: 'skewer', accColor: C.brown, cheeks: true },
  { key: 'guitarist', label: 'Straßenmusiker', body: 'slim', skin: 1, hair: 'wavy', hairColor: H.brown, headwear: 'beanie', headwearColor: C.mustard, top: 'jacket', topColor: C.denim, bottom: 'jeans', bottomColor: C.navy, shoes: 'boots', eyes: 'sleepy', mouth: 'smile', facial: 'stubble', accessory: 'guitar', accColor: C.brown },
  { key: 'photographer', label: 'Fotografin', body: 'regular', skin: 0, hair: 'bob', hairColor: H.auburn, headwear: 'beret', headwearColor: C.black, top: 'stripes', topColor: C.navy, bottom: 'pants', bottomColor: C.khaki, shoes: 'sneakers', eyes: 'dot', mouth: 'smile', glasses: 'square', accessory: 'camera', accColor: C.charcoal },
  { key: 'surfer', label: 'Surfer', body: 'tall', skin: 3, hair: 'curly', hairColor: H.platinum, headwear: 'none', top: 'tank', topColor: C.teal, bottom: 'shorts', bottomColor: C.orange, shoes: 'flipflops', eyes: 'happy', mouth: 'tongue', glasses: 'sun', accessory: 'coconut', accColor: C.green },
  { key: 'grandpa', label: 'Opa mit Karte', body: 'regular', skin: 2, hair: 'bald', hairColor: H.white, headwear: 'straw', top: 'polo', topColor: C.mint ?? C.lime, bottom: 'pants', bottomColor: C.brown, shoes: 'sandals', eyes: 'dot', mouth: 'smile', glasses: 'nerd', facial: 'moustache', accessory: 'map', accColor: C.cream },
  { key: 'gamer', label: 'Gamer', body: 'round', skin: 1, hair: 'spiky', hairColor: H.teal, headwear: 'headphones', headwearColor: C.charcoal, top: 'hoodie', topColor: C.purple, bottom: 'jeans', bottomColor: C.charcoal, shoes: 'sneakers', eyes: 'big', mouth: 'open', accessory: 'phone', accColor: C.black },
  { key: 'schoolkid', label: 'Schulkind', body: 'kid', skin: 2, hair: 'bob', hairColor: H.black, headwear: 'none', top: 'shirt', topColor: C.white, bottom: 'skirt', bottomColor: C.navy, shoes: 'sneakers', eyes: 'big', mouth: 'grin', accessory: 'icecream', accColor: C.pink, cheeks: true },
  { key: 'businessman', label: 'Pendler', body: 'tall', skin: 1, hair: 'quiff', hairColor: H.espresso, headwear: 'none', top: 'jacket', topColor: C.charcoal, bottom: 'pants', bottomColor: C.charcoal, shoes: 'boots', eyes: 'sleepy', mouth: 'o', glasses: 'square', accessory: 'suitcase', accColor: C.brown },
  { key: 'punk', label: 'Punk', body: 'slim', skin: 0, hair: 'mohawk', hairColor: H.pink, headwear: 'none', top: 'jacket', topColor: C.black, bottom: 'jeans', bottomColor: C.charcoal, shoes: 'boots', eyes: 'dot', mouth: 'smirk', accessory: 'none' },
  { key: 'durianfan', label: 'Durian-Liebhaber', body: 'stocky', skin: 4, hair: 'short', hairColor: H.black, headwear: 'cap', headwearColor: C.saffron, top: 'jersey', topColor: C.blue, bottom: 'shorts', bottomColor: C.navy, shoes: 'flipflops', eyes: 'happy', mouth: 'grin', facial: 'goatee', accessory: 'durian', accColor: C.lime },
  { key: 'artist', label: 'Künstlerin', body: 'regular', skin: 5, hair: 'afro', hairColor: H.black, headwear: 'flower', headwearColor: C.pink, top: 'overalls', topColor: C.mustard, bottom: 'jeans', bottomColor: C.denim, shoes: 'sneakers', eyes: 'happy', mouth: 'smile', glasses: 'round', accessory: 'umbrella', accColor: C.teal, cheeks: true },
  { key: 'biker', label: 'Moped-Kurier', body: 'regular', skin: 3, hair: 'short', hairColor: H.black, headwear: 'helmet', headwearColor: C.orange, top: 'jacket', topColor: C.orange, bottom: 'jeans', bottomColor: C.denim, shoes: 'sneakers', eyes: 'dot', mouth: 'smile', accessory: 'duffel', accColor: C.green },
  { key: 'yogi', label: 'Yoga-Lehrerin', body: 'slim', skin: 1, hair: 'topknot', hairColor: H.chestnut, headwear: 'headband', headwearColor: C.teal, top: 'tank', topColor: C.pink, bottom: 'elephant', bottomColor: C.teal, shoes: 'sandals', eyes: 'sleepy', mouth: 'smile', accessory: 'coconut', accColor: C.green },
  { key: 'catgirl', label: 'Cosplayerin', body: 'kid', skin: 0, hair: 'long', hairColor: H.purple, headwear: 'catEars', headwearColor: C.purple, top: 'sweater', topColor: C.pink, bottom: 'skirt', bottomColor: C.charcoal, shoes: 'boots', eyes: 'star', mouth: 'cat', accessory: 'plushElephant', accColor: C.grey, cheeks: true },
  { key: 'golfer', label: 'Rentner im Urlaub', body: 'round', skin: 0, hair: 'sidepart', hairColor: H.white, headwear: 'visor', headwearColor: C.white, top: 'hawaiian', topColor: C.sky, bottom: 'shorts', bottomColor: C.khaki, shoes: 'sandals', eyes: 'happy', mouth: 'grin', facial: 'beard', accessory: 'camera', accColor: C.black },
  { key: 'student', label: 'Studentin', body: 'regular', skin: 2, hair: 'ponytail', hairColor: H.brown, headwear: 'cap', headwearColor: C.navy, top: 'sweater', topColor: C.green, bottom: 'jeans', bottomColor: C.denim, shoes: 'sneakers', eyes: 'dot', mouth: 'smile', glasses: 'nerd', accessory: 'backpack', accColor: C.red },
  { key: 'rocker', label: 'Rocker', body: 'stocky', skin: 1, hair: 'long', hairColor: H.black, headwear: 'bandana', headwearColor: C.black, top: 'tshirt', topColor: C.black, bottom: 'jeans', bottomColor: C.charcoal, shoes: 'boots', eyes: 'dot', mouth: 'tongue', facial: 'beard', glasses: 'sun', accessory: 'guitar', accColor: C.red },
  { key: 'kidexplorer', label: 'Kleiner Entdecker', body: 'kid', skin: 4, hair: 'curly', hairColor: H.espresso, headwear: 'bucket', headwearColor: C.lime, top: 'tshirt', topColor: C.orange, bottom: 'shorts', bottomColor: C.green, shoes: 'sneakers', eyes: 'big', mouth: 'open', accessory: 'map', accColor: C.cream, cheeks: true },
  { key: 'fashion', label: 'Fashionista', body: 'tall', skin: 5, hair: 'bun', hairColor: H.blonde, headwear: 'none', top: 'jacket', topColor: C.magenta, bottom: 'pants', bottomColor: C.white, shoes: 'boots', eyes: 'wink', mouth: 'smirk', glasses: 'sun', accessory: 'phone', accColor: C.pink },
  { key: 'fisher', label: 'Fischer', body: 'regular', skin: 5, hair: 'buzz', hairColor: H.grey, headwear: 'straw', top: 'shirt', topColor: C.khaki, bottom: 'elephant', bottomColor: C.navy, shoes: 'flipflops', eyes: 'sleepy', mouth: 'smile', facial: 'stubble', accessory: 'duffel', accColor: C.blue },
  { key: 'footballfan', label: 'Fußballfan', body: 'round', skin: 3, hair: 'spiky', hairColor: H.black, headwear: 'none', top: 'jersey', topColor: C.red, bottom: 'shorts', bottomColor: C.white, shoes: 'sneakers', eyes: 'happy', mouth: 'open', accessory: 'flag', accColor: C.blue, cheeks: true },
  { key: 'nerd', label: 'Technik-Nerd', body: 'slim', skin: 1, hair: 'curly', hairColor: H.ginger, headwear: 'none', top: 'polo', topColor: C.sky, bottom: 'pants', bottomColor: C.khaki, shoes: 'sneakers', eyes: 'dot', mouth: 'o', glasses: 'nerd', accessory: 'phone', accColor: C.charcoal, cheeks: true },
  { key: 'hippie', label: 'Hippie', body: 'tall', skin: 0, hair: 'wavy', hairColor: H.ginger, headwear: 'flower', headwearColor: C.mustard, top: 'dress', topColor: C.lime, bottom: 'skirt', bottomColor: C.lime, shoes: 'sandals', eyes: 'happy', mouth: 'smile', glasses: 'round', accessory: 'guitar', accColor: C.saffron },
  { key: 'icecreamkid', label: 'Eisfan', body: 'kid', skin: 1, hair: 'spiky', hairColor: H.blonde, headwear: 'cap', headwearColor: C.red, top: 'stripes', topColor: C.red, bottom: 'shorts', bottomColor: C.denim, shoes: 'sandals', eyes: 'happy', mouth: 'tongue', accessory: 'icecream', accColor: C.mint ?? C.green, cheeks: true },
  { key: 'traveler', label: 'Weltenbummlerin', body: 'regular', skin: 4, hair: 'long', hairColor: H.black, headwear: 'straw', top: 'shirt', topColor: C.cream, bottom: 'pants', bottomColor: C.teal, shoes: 'sneakers', eyes: 'dot', mouth: 'smile', glasses: 'sun', accessory: 'suitcase', accColor: C.pink },
  { key: 'skater', label: 'Skater', body: 'slim', skin: 3, hair: 'short', hairColor: H.brown, headwear: 'beanie', headwearColor: C.red, top: 'hoodie', topColor: C.grey, bottom: 'shorts', bottomColor: C.charcoal, shoes: 'sneakers', eyes: 'sleepy', mouth: 'smirk', accessory: 'bubbletea', accColor: C.brown },
  { key: 'auntie', label: 'Marktfrau', body: 'stocky', skin: 4, hair: 'bun', hairColor: H.espresso, headwear: 'ngob', top: 'shirt', topColor: C.purple, bottom: 'skirt', bottomColor: C.green, shoes: 'flipflops', eyes: 'happy', mouth: 'grin', accessory: 'umbrella', accColor: C.red, cheeks: true },
  { key: 'cyclist', label: 'Radlerin', body: 'tall', skin: 2, hair: 'ponytail', hairColor: H.blonde, headwear: 'helmet', headwearColor: C.lime, top: 'jersey', topColor: C.lime, bottom: 'shorts', bottomColor: C.black, shoes: 'sneakers', eyes: 'dot', mouth: 'grin', glasses: 'sun', accessory: 'bubbletea', accColor: C.saffron },
  { key: 'dj', label: 'DJ', body: 'regular', skin: 6, hair: 'afro', hairColor: H.blue, headwear: 'headphones', headwearColor: C.white, top: 'tshirt', topColor: C.teal, bottom: 'jeans', bottomColor: C.charcoal, shoes: 'sneakers', eyes: 'dot', mouth: 'grin', glasses: 'sun', accessory: 'none' },
  { key: 'teacher', label: 'Lehrer', body: 'regular', skin: 2, hair: 'sidepart', hairColor: H.black, headwear: 'none', top: 'sweater', topColor: C.mustard, bottom: 'pants', bottomColor: C.navy, shoes: 'boots', eyes: 'dot', mouth: 'smile', glasses: 'square', facial: 'moustache', accessory: 'map', accColor: C.cream },
  { key: 'tourist', label: 'Pauschaltourist', body: 'round', skin: 0, hair: 'short', hairColor: H.ginger, headwear: 'cap', headwearColor: C.white, top: 'hawaiian', topColor: C.pink, bottom: 'shorts', bottomColor: C.sky, shoes: 'sandals', eyes: 'big', mouth: 'open', glasses: 'sun', accessory: 'camera', accColor: C.black, cheeks: true },
  { key: 'goth', label: 'Gothic', body: 'slim', skin: 0, hair: 'long', hairColor: H.black, headwear: 'none', top: 'dress', topColor: C.black, bottom: 'skirt', bottomColor: C.black, shoes: 'boots', eyes: 'sleepy', mouth: 'smirk', accessory: 'umbrella', accColor: C.black },
  { key: 'mangoseller', label: 'Mango-Verkäufer', body: 'stocky', skin: 5, hair: 'buzz', hairColor: H.black, headwear: 'visor', headwearColor: C.green, top: 'tshirt', topColor: C.saffron, bottom: 'pants', bottomColor: C.brown, shoes: 'flipflops', eyes: 'happy', mouth: 'grin', facial: 'moustache', accessory: 'skewer', accColor: C.orange },
  { key: 'twins', label: 'Zopfmädchen', body: 'kid', skin: 3, hair: 'pigtails', hairColor: H.black, headwear: 'flower', headwearColor: C.white, top: 'dress', topColor: C.sky, bottom: 'skirt', bottomColor: C.sky, shoes: 'sandals', eyes: 'big', mouth: 'smile', accessory: 'plushElephant', accColor: C.pink, cheeks: true },
  { key: 'climber', label: 'Abenteurer', body: 'tall', skin: 4, hair: 'short', hairColor: H.espresso, headwear: 'bandana', headwearColor: C.green, top: 'shirt', topColor: C.khaki, bottom: 'pants', bottomColor: C.green, shoes: 'boots', eyes: 'dot', mouth: 'smile', facial: 'beard', accessory: 'backpack', accColor: C.navy },
  { key: 'popstar', label: 'Popstar', body: 'slim', skin: 2, hair: 'quiff', hairColor: H.platinum, headwear: 'none', top: 'jacket', topColor: C.purple, bottom: 'pants', bottomColor: C.black, shoes: 'boots', eyes: 'wink', mouth: 'grin', glasses: 'sun', accessory: 'none' },
  { key: 'sleepy', label: 'Morgenmuffel', body: 'round', skin: 1, hair: 'curly', hairColor: H.chestnut, headwear: 'beanie', headwearColor: C.sky, top: 'hoodie', topColor: C.navy, bottom: 'pants', bottomColor: C.grey, shoes: 'flipflops', eyes: 'sleepy', mouth: 'o', accessory: 'bubbletea', accColor: C.brown },
];

const DEFAULT_SPEC = {
  body: 'regular', skin: 1, hair: 'short', hairColor: H.brown, headwear: 'none', headwearColor: C.red,
  top: 'tshirt', topColor: C.sky, bottom: 'shorts', bottomColor: C.navy, shoes: 'sneakers', shoeColor: null,
  eyes: 'dot', mouth: 'smile', facial: 'none', glasses: 'none', accessory: 'none', accColor: C.orange, cheeks: false,
};

export function normalizeSpec(spec) {
  const s = { ...DEFAULT_SPEC };
  for (const [k, v] of Object.entries(spec || {})) if (v !== undefined && v !== null) s[k] = v;
  if (s.top === 'dress') { s.bottom = 'skirt'; s.bottomColor = s.topColor; }
  if (!s.shoeColor) s.shoeColor = { flipflops: C.coral, sneakers: C.white, boots: C.brown, sandals: C.brown }[s.shoes] || C.charcoal;
  return s;
}

/** Signatur der optisch auffälligsten Merkmale – zwei Figuren mit gleicher Signatur sind "gleich". */
export function signature(s) {
  return [s.hair, s.hairColor, s.headwear, s.top, s.topColor, s.accessory, s.glasses, s.body].join('|');
}

/** Deterministischer Zufallsgenerator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const values = (o) => Object.values(o);

function weighted(r, entries) {
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [v, w] of entries) { x -= w; if (x <= 0) return v; }
  return entries[entries.length - 1][0];
}

/** Erzeugt eine stimmige Zufallsfigur aus den Merkmalen. */
export function randomSpec(r) {
  const top = pick(r, TOPS);
  let bottom = pick(r, BOTTOMS);
  if (top === 'dress') bottom = 'skirt';
  const topColor = pick(r, values(CLOTH));
  let bottomColor = top === 'dress' ? topColor : pick(r, values(CLOTH));
  if (bottomColor === topColor && top !== 'dress') bottomColor = pick(r, [C.denim, C.charcoal, C.khaki, C.navy]);
  const hair = pick(r, HAIR_STYLES);
  const naturalHair = [H.black, H.espresso, H.brown, H.chestnut, H.auburn, H.ginger, H.blonde, H.grey, H.platinum, H.white];
  return normalizeSpec({
    body: weighted(r, [['slim', 3], ['regular', 4], ['round', 2], ['tall', 2], ['kid', 1.3], ['stocky', 2]]),
    skin: Math.floor(r() * SKIN.length),
    hair,
    hairColor: r() < 0.82 ? pick(r, naturalHair) : pick(r, [H.pink, H.teal, H.purple, H.blue, H.mint]),
    headwear: weighted(r, HEADWEAR.map((h) => [h, h === 'none' ? 7 : 1])),
    headwearColor: pick(r, values(CLOTH)),
    top, topColor, bottom, bottomColor,
    shoes: pick(r, SHOES),
    eyes: pick(r, EYES),
    mouth: pick(r, MOUTHS),
    facial: r() < 0.22 ? pick(r, FACIAL.slice(1)) : 'none',
    glasses: r() < 0.3 ? pick(r, GLASSES.slice(1)) : 'none',
    accessory: weighted(r, ACCESSORIES.map((a) => [a, a === 'none' ? 3 : 1])),
    accColor: pick(r, values(CLOTH)),
    cheeks: r() < 0.4,
  });
}

/** Variante eines Presets: gleiche Grundidee, andere Farben – für sehr große Raids. */
function recolor(preset, r) {
  const s = normalizeSpec(preset);
  return normalizeSpec({
    ...s,
    key: undefined,
    skin: Math.floor(r() * SKIN.length),
    hairColor: pick(r, values(HAIR_COLORS)),
    topColor: pick(r, values(CLOTH)),
    bottomColor: s.top === 'dress' ? undefined : pick(r, values(CLOTH)),
    headwearColor: pick(r, values(CLOTH)),
    accColor: pick(r, values(CLOTH)),
    eyes: pick(r, EYES),
    mouth: pick(r, MOUTHS),
  });
}

/**
 * Ordnet jedem Teilnehmer zufällig einen eigenen Avatar zu.
 * 1. Zuerst die handgestalteten Charaktere in zufälliger Reihenfolge (maximale Unterscheidbarkeit).
 * 2. Danach Farbvarianten der Presets und frei kombinierte Figuren – jeweils mit eindeutiger Signatur.
 */
export function assignAvatars(participants, seed = Math.floor(Math.random() * 2 ** 32)) {
  const pool = new AvatarPool(seed);
  return participants.map((p) => ({ ...p, avatar: pool.next() }));
}

/**
 * Vergibt Avatare einzeln nacheinander (z. B. sobald ein Chatter dem Raid beitritt),
 * ohne innerhalb eines Raids eine Figur doppelt zu vergeben.
 */
export class AvatarPool {
  constructor(seed = Math.floor(Math.random() * 2 ** 32)) {
    this.r = rng(seed);
    this.presets = PRESETS.map((p) => normalizeSpec(p));
    for (let i = this.presets.length - 1; i > 0; i--) {
      const j = Math.floor(this.r() * (i + 1));
      [this.presets[i], this.presets[j]] = [this.presets[j], this.presets[i]];
    }
    this.idx = 0;
    this.used = new Set();
  }
  next() {
    const r = this.r;
    let spec;
    if (this.idx < this.presets.length) {
      spec = this.presets[this.idx];
    } else {
      for (let tries = 0; tries < 60; tries++) {
        const cand = tries % 2 === 0 ? recolor(pick(r, PRESETS), r) : randomSpec(r);
        if (!this.used.has(signature(cand))) { spec = cand; break; }
      }
      spec ||= randomSpec(r);
    }
    this.idx++;
    this.used.add(signature(spec));
    return spec;
  }
}

/** Avatar des Raidleaders (Lokführer-Mütze). Ohne Schlüssel bei jedem Aufruf zufällig. */
export function leaderAvatar(userKey = null) {
  const r = rng(userKey == null ? Math.floor(Math.random() * 2 ** 32) : hashString(String(userKey)));
  const base = r() < 0.5 ? recolor(pick(r, PRESETS), r) : randomSpec(r);
  return normalizeSpec({
    ...base,
    body: base.body === 'kid' ? 'regular' : base.body,
    headwear: 'driverCap',
    headwearColor: '#24426e',
    eyes: pick(r, ['happy', 'big', 'wink', 'dot']),
    mouth: pick(r, ['grin', 'open', 'smile']),
    accessory: 'none',
    glasses: r() < 0.25 ? 'sun' : 'none',
    scarf: '#e23c3c',
  });
}
