// Bahnhofsdurchsage per Windows-Sprachausgabe (läuft lokal, ohne Internet).
// Ergebnisse werden in data/tts zwischengespeichert und unter /tts/<hash>.wav ausgeliefert.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tts.ps1');

export const DEFAULT_ANNOUNCEMENT = 'Achtung an Gleis 1. Der Raid Train aus dem Kanal {leader} fährt ein. Bitte Vorsicht an der Bahnsteigkante.';

export class Announcer {
  constructor({ dir, log, enabled = process.platform === 'win32' }) {
    this.dir = dir;
    this.log = log || { info() {}, warn() {} };
    this.enabled = enabled;
    this.running = new Map();
    this.failed = false;
  }

  /** Text mit Platzhaltern füllen. Unterstriche/Ziffern in Kanalnamen sprechbar machen. */
  static fill(template, { leader = '' } = {}) {
    const spoken = String(leader).replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'einem befreundeten Kanal';
    return String(template || DEFAULT_ANNOUNCEMENT).replace(/\{leader\}/g, spoken).slice(0, 400);
  }

  /** Liefert die URL der Durchsage (erzeugt sie bei Bedarf). null, wenn keine Stimme verfügbar ist. */
  async get(text) {
    if (!this.enabled || !text) return null;
    const hash = crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
    const file = path.join(this.dir, `${hash}.wav`);
    const url = `/tts/${hash}.wav`;
    if (fs.existsSync(file)) return url;
    if (this.running.has(hash)) return this.running.get(hash);
    const p = new Promise((resolve) => {
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = `${file}.part`;
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT],
        { env: { ...process.env, RT_TEXT: text, RT_OUT: tmp }, windowsHide: true, timeout: 20000 },
        (err, stdout) => {
          this.running.delete(hash);
          if (err || !fs.existsSync(tmp)) {
            if (!this.failed) this.log.warn(`Durchsage konnte nicht erzeugt werden (keine deutsche Windows-Stimme?): ${err?.message || 'unbekannt'}`);
            this.failed = true;
            resolve(null);
            return;
          }
          fs.renameSync(tmp, file);
          this.log.info(`Durchsage erzeugt (${String(stdout).trim().replace(/^OK /, '')}).`);
          this.cleanup();
          resolve(url);
        });
    });
    this.running.set(hash, p);
    return p;
  }

  /** Höchstens 40 Dateien behalten. */
  cleanup() {
    try {
      const files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.wav'))
        .map((f) => ({ f, t: fs.statSync(path.join(this.dir, f)).mtimeMs }))
        .sort((a, b) => b.t - a.t);
      for (const { f } of files.slice(40)) fs.rmSync(path.join(this.dir, f), { force: true });
    } catch { /* egal */ }
  }
}
