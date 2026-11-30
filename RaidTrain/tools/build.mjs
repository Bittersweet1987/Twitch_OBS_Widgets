// Baut die auslieferbare App: dist/RaidTrain/ (RaidTrain.exe + Server + eigene Node-Laufzeit)
// und dist/RaidTrain-<version>.zip (für GitHub-Releases / automatische Updates).
// Aufruf: node tools/build.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const dist = path.join(root, 'dist');
const out = path.join(dist, 'RaidTrain');
const zip = path.join(dist, `${app.assetPrefix}${app.version}.zip`);

const log = (m) => console.log(`• ${m}`);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1) App-Hülle kompilieren (csc.exe des .NET Framework 4 – auf jedem Windows vorhanden)
const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const vendor = path.join(root, 'launcher', 'vendor');
execFileSync(csc, [
  '-nologo', '-target:winexe', '-platform:x64', '-optimize+',
  `-out:${path.join(out, 'RaidTrain.exe')}`,
  `-win32icon:${path.join(root, 'launcher', 'app.ico')}`,
  '-r:System.dll', '-r:System.Drawing.dll', '-r:System.Windows.Forms.dll',
  `-r:${path.join(vendor, 'Microsoft.Web.WebView2.Core.dll')}`,
  `-r:${path.join(vendor, 'Microsoft.Web.WebView2.WinForms.dll')}`,
  path.join(root, 'launcher', 'RaidTrain.cs'),
], { stdio: 'inherit' });
for (const f of fs.readdirSync(vendor)) fs.copyFileSync(path.join(vendor, f), path.join(out, f));
log('RaidTrain.exe kompiliert');

// 2) Anwendungsdateien
const copy = (rel, filter = () => true) => fs.cpSync(path.join(root, rel), path.join(out, rel), { recursive: true, filter: (src) => filter(path.relative(root, src)) });
for (const f of ['app.json', 'package.json', 'README.md']) copy(f);
copy('server');
copy('public', (rel) => !rel.replace(/\\/g, '/').startsWith('public/dev'));
log('Server und Oberfläche kopiert');

// 3) Eigene Node-Laufzeit (Nutzer müssen nichts installieren)
fs.mkdirSync(path.join(out, 'runtime'), { recursive: true });
fs.copyFileSync(process.execPath, path.join(out, 'runtime', 'node.exe'));
const nodeLicense = path.join(path.dirname(process.execPath), 'LICENSE');
if (fs.existsSync(nodeLicense)) fs.copyFileSync(nodeLicense, path.join(out, 'runtime', 'LICENSE-node.txt'));
log(`Node ${process.version} eingebunden`);

fs.writeFileSync(path.join(out, 'DRITTANBIETER.txt'), [
  'Raid Train enthält folgende Komponenten von Drittanbietern:',
  '',
  `- Node.js ${process.version} (runtime/node.exe) – MIT-Lizenz, siehe runtime/LICENSE-node.txt`,
  '- Microsoft Edge WebView2 SDK (Microsoft.Web.WebView2.*.dll, WebView2Loader.dll) – BSD-Lizenz, © Microsoft Corporation',
  '',
  'Alle Grafiken und Klänge von Raid Train sind eigene Arbeiten bzw. werden zur Laufzeit erzeugt.',
  '',
].join('\r\n'));

// 4) ZIP für das Release
fs.rmSync(zip, { force: true });
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `Compress-Archive -Path '${out}' -DestinationPath '${zip}' -CompressionLevel Optimal`], { stdio: 'inherit' });
const mb = (fs.statSync(zip).size / 1024 / 1024).toFixed(1);
log(`${path.relative(root, zip)} erstellt (${mb} MB) – Version ${app.version}`);
