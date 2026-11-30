// Updates über GitHub-Releases (Repo + Tag-Präfix aus app.json, z. B. "raidtrain-v1.0.7").
// Ablauf: Release-Liste prüfen → ZIP-Asset herunterladen → in data/update/staging entpacken →
// Server beendet sich mit Code 42 → RaidTrain.exe kopiert die neuen Dateien (data/ bleibt unberührt)
// und startet neu. Die Download-Adresse wird ausschließlich aus der GitHub-API ermittelt.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readJson, writeJsonAtomic } from './util.js';

export const UPDATE_EXIT_CODE = 42;

export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
  return m ? m.slice(1).map(Number) : null;
}
export function compareVersions(a, b) {
  const x = parseVersion(a) || [0, 0, 0];
  const y = parseVersion(b) || [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

const ALLOWED_DOWNLOAD_HOSTS = ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];

export class Updater extends EventEmitter {
  constructor({ appInfo, rootDir, dataDir, fetch: f = globalThis.fetch, log, underLauncher = process.env.RAIDTRAIN_LAUNCHER === '1', feedUrl = process.env.RAIDTRAIN_UPDATE_FEED }) {
    super();
    this.app = appInfo;
    this.rootDir = rootDir;
    this.dir = path.join(dataDir, 'update');
    this.fetch = f;
    this.log = log || { info() {}, warn() {}, error() {} };
    this.underLauncher = underLauncher;
    this.state = { status: 'idle', current: appInfo.version, latest: null, notes: '', url: null, publishedAt: null, error: null, checkedAt: null, progress: 0 };
    this.release = null;
    // Nur für Tests: lokale Update-Quelle (http://127.0.0.1/…) statt GitHub
    this.feedUrl = feedUrl && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(feedUrl) ? feedUrl : null;
  }

  publicState() {
    return { ...this.state, canInstall: this.underLauncher, repo: this.app.repo };
  }

  _set(patch) {
    Object.assign(this.state, patch);
    this.emit('change', this.publicState());
  }

  async check() {
    this._set({ status: 'checking', error: null });
    try {
      const res = await this.fetch(this.feedUrl || `https://api.github.com/repos/${this.app.repo}/releases?per_page=30`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RaidTrain-Updater' },
      });
      if (!res.ok) throw new Error(`GitHub antwortete mit Status ${res.status}.`);
      const list = await res.json();
      const releases = list
        .filter((r) => !r.draft && !r.prerelease && String(r.tag_name).startsWith(this.app.tagPrefix))
        .map((r) => ({ r, v: String(r.tag_name).slice(this.app.tagPrefix.length) }))
        .filter((x) => parseVersion(x.v))
        .sort((a, b) => compareVersions(b.v, a.v));
      const best = releases[0];
      if (!best) {
        this.release = null;
        this._set({ status: 'current', latest: null, checkedAt: Date.now() });
        return this.publicState();
      }
      const asset = (best.r.assets || []).find((a) => a.name.startsWith(this.app.assetPrefix) && a.name.endsWith('.zip'));
      this.release = asset ? { version: best.v, asset } : null;
      const newer = compareVersions(best.v, this.app.version) > 0;
      this._set({
        status: newer ? (asset ? 'available' : 'noasset') : 'current',
        latest: best.v,
        notes: String(best.r.body || '').slice(0, 4000),
        url: best.r.html_url,
        publishedAt: best.r.published_at,
        checkedAt: Date.now(),
      });
      if (newer) this.log.info(`Update verfügbar: ${best.v} (installiert: ${this.app.version}).`);
    } catch (e) {
      this._set({ status: 'error', error: e.message, checkedAt: Date.now() });
    }
    return this.publicState();
  }

  /** Lädt das Update herunter, entpackt es und beendet danach den Server (Launcher übernimmt). */
  async install() {
    if (!this.underLauncher) throw new Error('Updates können nur in der Raid Train-App (RaidTrain.exe) installiert werden.');
    if (!this.release || compareVersions(this.release.version, this.app.version) <= 0) throw new Error('Kein Update verfügbar.');
    const { asset, version } = this.release;
    const url = new URL(asset.browser_download_url);
    const local = this.feedUrl && url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
    if (!local && (url.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.includes(url.hostname))) throw new Error('Unerwartete Download-Adresse.');
    this._set({ status: 'downloading', progress: 0, error: null });
    try {
      fs.rmSync(this.dir, { recursive: true, force: true });
      fs.mkdirSync(this.dir, { recursive: true });
      const zip = path.join(this.dir, 'update.zip');
      const res = await this.fetch(url, { headers: { 'User-Agent': 'RaidTrain-Updater', Accept: 'application/octet-stream' } });
      if (!res.ok) throw new Error(`Download fehlgeschlagen (HTTP ${res.status}).`);
      const total = Number(res.headers.get('content-length')) || asset.size || 0;
      const out = fs.createWriteStream(zip);
      let got = 0;
      for await (const chunk of res.body) {
        got += chunk.length;
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        if (total) this._set({ progress: Math.round((got / total) * 100) });
      }
      await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
      if (asset.size && got !== asset.size) throw new Error('Download unvollständig.');

      this._set({ status: 'extracting' });
      const staging = path.join(this.dir, 'staging');
      await new Promise((resolve, reject) => {
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
          'Expand-Archive -LiteralPath $env:HT_ZIP -DestinationPath $env:HT_DEST -Force'],
        { env: { ...process.env, HT_ZIP: zip, HT_DEST: staging }, windowsHide: true, timeout: 120000 },
        (err) => (err ? reject(new Error(`Entpacken fehlgeschlagen: ${err.message}`)) : resolve()));
      });
      // Das ZIP enthält einen Ordner "Raid Train" oder die Dateien direkt
      let root = staging;
      if (!fs.existsSync(path.join(root, 'app.json'))) {
        const sub = fs.readdirSync(staging).map((d) => path.join(staging, d)).find((d) => fs.existsSync(path.join(d, 'app.json')));
        if (!sub) throw new Error('Das Update-Paket ist ungültig (app.json fehlt).');
        root = sub;
      }
      const info = readJson(path.join(root, 'app.json'), {});
      if (info.version !== version) throw new Error(`Das Paket enthält Version ${info.version} statt ${version}.`);
      if (!fs.existsSync(path.join(root, 'server', 'index.js'))) throw new Error('Das Update-Paket ist unvollständig.');
      writeJsonAtomic(path.join(this.dir, 'pending.json'), { from: this.app.version, to: version, source: root });
      fs.rmSync(zip, { force: true });
      this._set({ status: 'restarting' });
      this.log.info(`Update ${version} bereit – Raid Train startet neu.`);
      this.emit('restart');
      return { ok: true, version };
    } catch (e) {
      this._set({ status: 'error', error: e.message });
      throw e;
    }
  }
}
