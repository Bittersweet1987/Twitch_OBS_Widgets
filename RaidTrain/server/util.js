// Kleine Hilfsfunktionen: Logging mit Ringpuffer, atomares JSON-Speichern, IDs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

class Logger extends EventEmitter {
  constructor(max = 300) {
    super();
    this.max = max;
    this.entries = [];
    this.quiet = false;
  }
  _add(level, scope, msg) {
    const entry = { ts: Date.now(), level, scope, msg: String(msg) };
    this.entries.push(entry);
    if (this.entries.length > this.max) this.entries.splice(0, this.entries.length - this.max);
    if (!this.quiet) {
      const t = new Date(entry.ts).toLocaleTimeString('de-DE');
      const line = `[${t}] ${level.toUpperCase().padEnd(5)} ${scope}: ${entry.msg}`;
      (level === 'error' ? console.error : console.log)(line);
    }
    this.emit('entry', entry);
  }
  scope(name) {
    return {
      info: (m) => this._add('info', name, m),
      warn: (m) => this._add('warn', name, m),
      error: (m) => this._add('error', name, m),
      debug: (m) => { if (process.env.RAIDTRAIN_DEBUG) this._add('debug', name, m); },
    };
  }
}

export const logger = new Logger();

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/** Schreibt JSON atomar (temp-Datei + rename), damit bei Absturz keine halbe Datei entsteht. */
export function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function newId(prefix = '') {
  return prefix + crypto.randomBytes(6).toString('hex');
}

/** Begrenzte Menge zur Duplikaterkennung (z. B. EventSub message_id). */
export class LruSet {
  constructor(max = 1000) {
    this.max = max;
    this.map = new Map();
  }
  has(key) { return this.map.has(key); }
  add(key) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, true);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
  /** true, wenn der Schlüssel neu war. */
  addIfNew(key) {
    if (this.map.has(key)) return false;
    this.add(key);
    return true;
  }
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}
