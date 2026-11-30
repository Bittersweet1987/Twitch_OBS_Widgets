// Erzeugt launcher/app.ico aus public/dev/icon.html (benötigt laufenden Server + Microsoft Edge).
// Aufruf: node tools/make-icon.mjs [http://localhost:4580]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:4580';
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!edge) throw new Error('Microsoft Edge nicht gefunden.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-icon-'));
const html = execFileSync(edge, ['--headless=new', '--disable-gpu', `--user-data-dir=${profile}`, '--virtual-time-budget=5000', '--dump-dom', `${base}/dev/icon.html`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
fs.rmSync(profile, { recursive: true, force: true });
const images = [...html.matchAll(/(\d+):data:image\/png;base64,([A-Za-z0-9+/=]+)/g)].map((m) => ({ size: Number(m[1]), png: Buffer.from(m[2], 'base64') }));
if (!images.length) throw new Error('Keine Bilder gefunden.');

// ICO-Datei mit PNG-Einträgen (Windows Vista+)
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
const dir = Buffer.alloc(16 * images.length);
let offset = 6 + dir.length;
images.forEach((img, i) => {
  const o = i * 16;
  dir.writeUInt8(img.size >= 256 ? 0 : img.size, o);
  dir.writeUInt8(img.size >= 256 ? 0 : img.size, o + 1);
  dir.writeUInt8(0, o + 2);
  dir.writeUInt8(0, o + 3);
  dir.writeUInt16LE(1, o + 4);
  dir.writeUInt16LE(32, o + 6);
  dir.writeUInt32LE(img.png.length, o + 8);
  dir.writeUInt32LE(offset, o + 12);
  offset += img.png.length;
});
const ico = Buffer.concat([header, dir, ...images.map((i) => i.png)]);
fs.writeFileSync(path.join(root, 'launcher', 'app.ico'), ico);
fs.writeFileSync(path.join(root, 'launcher', 'app-256.png'), images[0].png);
console.log(`app.ico geschrieben (${images.map((i) => i.size).join(', ')} px).`);
