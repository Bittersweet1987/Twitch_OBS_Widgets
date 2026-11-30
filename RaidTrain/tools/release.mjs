// Veröffentlicht eine neue Version auf GitHub (Bittersweet1987/Twitch_OBS_Widgets).
//
// Versionsschema x.y.z:
//   * Standard: nur z wird erhöht (jedes Update).
//   * y bzw. x nur auf ausdrückliche Anweisung: --minor bzw. --major
//
// Aufruf:
//   node tools/release.mjs --repo <Pfad zum geklonten Repo> [--minor|--major] [--notes "Text"] [--co-author "Name <mail>"] [--dry]
//   --first: aktuelle Version unverändert veröffentlichen (nur für das allererste Release)
//
// Ablauf: Version erhöhen → App bauen → Quellcode nach <repo>/RaidTrain kopieren → Commit + Tag
// "raidtrain-vX.Y.Z" → Push → GitHub-Release mit RaidTrain-X.Y.Z.zip (daraus holt sich die App das Update).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const repo = opt('--repo') && path.resolve(opt('--repo'));
const dry = flag('--dry');
if (!repo && !dry) throw new Error('Bitte --repo <Pfad zum Klon von Twitch_OBS_Widgets> angeben (oder --dry).');
if (flag('--minor') && flag('--major')) throw new Error('Entweder --minor oder --major.');

const appFile = path.join(root, 'app.json');
const app = JSON.parse(fs.readFileSync(appFile, 'utf8'));
const [x, y, z] = app.version.split('.').map(Number);
const next = flag('--major') ? `${x + 1}.0.0` : flag('--minor') ? `${x}.${y + 1}.0` : `${x}.${y}.${z + 1}`;
const first = flag('--first'); // erste Veröffentlichung: aktuelle Version unverändert veröffentlichen
const version = first ? app.version : next;
const tag = `${app.tagPrefix}${version}`;
const run = (cmd, a, cwd = repo) => { console.log(`$ ${cmd} ${a.join(' ')}`); return execFileSync(cmd, a, { cwd, stdio: 'inherit' }); };

if (repo) {
  const tags = execFileSync('git', ['tag', '--list', tag], { cwd: repo, encoding: 'utf8' }).trim();
  if (tags) throw new Error(`Tag ${tag} existiert bereits.`);
}

// 1) Version setzen
app.version = version;
app.releaseDate = new Date().toISOString().slice(0, 10);
fs.writeFileSync(appFile, `${JSON.stringify(app, null, 2)}\n`);
console.log(`Version: ${version}${flag('--minor') || flag('--major') ? ' (auf ausdrückliche Anweisung)' : ''}`);

// 2) Bauen und testen
execFileSync(process.execPath, ['--test', 'test/*.test.js'], { cwd: root, stdio: 'inherit' });
execFileSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { cwd: root, stdio: 'inherit' });
const zip = path.join(root, 'dist', `${app.assetPrefix}${version}.zip`);
if (dry) { console.log(`Probelauf fertig: ${zip}`); process.exit(0); }

// 3) Quellcode ins Repo spiegeln (ohne Laufzeitdaten und Build-Ergebnisse)
const target = path.join(repo, 'RaidTrain');
const include = ['app.json', 'package.json', 'README.md', 'CHANGELOG.md', 'Start-RaidTrain.cmd', '.gitignore', 'server', 'public', 'launcher', 'tools', 'test', 'docs'];
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
for (const item of include) {
  const src = path.join(root, item);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(target, item), { recursive: true });
}

// 4) Versionshinweise aus CHANGELOG.md (Abschnitt der Version) oder --notes
let notes = opt('--notes') || '';
const changelog = path.join(root, 'CHANGELOG.md');
if (!notes && fs.existsSync(changelog)) {
  const m = fs.readFileSync(changelog, 'utf8').match(new RegExp(`## ${version.replace(/\./g, '\\.')}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)`));
  notes = m ? m[1].trim() : '';
}
notes ||= `Raid Train ${version}`;

// 5) Commit, Tag, Push, Release
run('git', ['add', '-A', 'RaidTrain', 'README.md']);
const coAuthor = opt('--co-author');
run('git', ['commit', '-m', `Raid Train ${version}`, ...(coAuthor ? ['-m', `Co-Authored-By: ${coAuthor}`] : [])]);
run('git', ['tag', tag]);
run('git', ['push', 'origin', 'HEAD', '--tags']);
run('gh', ['release', 'create', tag, zip, '--title', `Raid Train ${version}`, '--notes', notes]);
console.log(`Veröffentlicht: ${tag}`);
