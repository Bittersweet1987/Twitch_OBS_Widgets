// Wiedergabe-Warteschlange: Fertig erfasste Raids werden nacheinander (FIFO) an die
// OBS-Browser-Quelle(n) geschickt. Ein Raid gilt als abgespielt, wenn alle Overlays "done"
// melden oder eine Sicherheits-Zeitüberschreitung greift. Die Warteschlange wird auf der
// Festplatte gespeichert, damit bei einem Neustart keine Raids verloren gehen.
import { EventEmitter } from 'node:events';
import { readJson, writeJsonAtomic } from '../util.js';

export class PlaybackQueue extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} [o.file]
   * @param {() => Array<{id:string, send:Function, meta:object}>} o.getOverlays
   */
  constructor({ file, getOverlays, timers = globalThis, now = Date.now, startTimeoutMs = 20000, log }) {
    super();
    this.file = file;
    this.getOverlays = getOverlays;
    this.timers = timers;
    this.now = now;
    this.startTimeoutMs = startTimeoutMs;
    this.log = log || { info() {}, warn() {} };
    const saved = file ? readJson(file, null) : null;
    this.items = Array.isArray(saved?.items) ? saved.items : [];
    // Ein beim Beenden laufender Raid wird erneut abgespielt.
    if (saved?.current) this.items.unshift(saved.current);
    this.current = null;
    this.timer = null;
    this.paused = false;
  }

  _persist() {
    if (!this.file) return;
    try {
      writeJsonAtomic(this.file, { items: this.items, current: this.current?.raid || null });
    } catch (e) {
      this.log.warn(`Warteschlange konnte nicht gespeichert werden: ${e.message}`);
    }
  }

  enqueue(raid) {
    this.items.push(raid);
    this._persist();
    this.emit('change');
    this.tick();
  }

  /** Overlays, die abspielen und bestätigen sollen. Vorschau-Fenster nur, wenn keine OBS-Quelle verbunden ist. */
  _targets() {
    const all = this.getOverlays();
    const primary = all.filter((c) => c.meta.role === 'overlay');
    return primary.length ? primary : all;
  }

  tick() {
    if (this.current || this.paused || !this.items.length) return;
    const targets = this._targets();
    if (!targets.length) return; // wartet, bis eine Browser-Quelle verbunden ist
    const raid = this.items.shift();
    this.current = { raid, pending: new Set(targets.map((t) => t.id)), startedAt: this.now(), duration: null };
    for (const t of this.getOverlays()) t.send({ type: 'play', raid });
    this._arm(this.startTimeoutMs);
    this._persist();
    this.log.info(`Animation gestartet: ${raid.leader?.name || '?'} mit ${raid.participants.length} Teilnehmern${raid.test ? ' (Test)' : ''}.`);
    this.emit('change');
  }

  _arm(ms) {
    this.timers.clearTimeout(this.timer);
    this.timer = this.timers.setTimeout(() => {
      this.log.warn('Overlay hat die Animation nicht rechtzeitig abgeschlossen – fahre fort.');
      this._finish();
    }, ms);
  }

  /** Overlay meldet Start mit erwarteter Dauer -> Sicherheits-Timeout anpassen. */
  onStarted(clientId, raidId, durationMs) {
    if (!this.current || this.current.raid.id !== raidId) return;
    const d = Number(durationMs);
    if (Number.isFinite(d) && d > 0 && (!this.current.duration || d > this.current.duration)) {
      this.current.duration = d;
      this._arm(d + 15000);
    }
  }

  onDone(clientId, raidId) {
    if (!this.current || this.current.raid.id !== raidId) return;
    this.current.pending.delete(clientId);
    if (this.current.pending.size === 0) this._finish();
  }

  /** Ein Overlay wurde getrennt: nicht mehr auf seine Bestätigung warten. */
  onOverlayGone(clientId) {
    if (!this.current) return;
    this.current.pending.delete(clientId);
    if (this.current.pending.size === 0) {
      // Niemand spielt mehr ab -> Raid zurück an den Anfang, sobald wieder eine Quelle da ist.
      if (!this._targets().length) {
        this.items.unshift(this.current.raid);
        this.timers.clearTimeout(this.timer);
        this.current = null;
        this._persist();
        this.emit('change');
        this.log.warn('Browser-Quelle getrennt – Raid wird erneut abgespielt, sobald sie wieder verbunden ist.');
        return;
      }
      this._finish();
    }
  }

  /** Neu verbundenes Overlay: Falls gerade etwas läuft, ebenfalls abspielen lassen. */
  onOverlayConnected(conn) {
    if (this.current) {
      conn.send({ type: 'play', raid: this.current.raid });
      if (conn.meta.role === 'overlay') {
        // Wurde bisher nur eine Vorschau bedient, wartet die Wiedergabe jetzt auf die echte Quelle.
        this.current.pending.add(conn.id);
      }
    } else {
      this.tick();
    }
  }

  _finish() {
    this.timers.clearTimeout(this.timer);
    const done = this.current;
    this.current = null;
    this._persist();
    if (done) this.emit('played', done.raid);
    this.emit('change');
    this.timers.setTimeout(() => this.tick(), 600);
  }

  skip() {
    if (!this.current) return false;
    for (const t of this.getOverlays()) t.send({ type: 'stop' });
    this._finish();
    return true;
  }

  clear() {
    this.items = [];
    this._persist();
    this.emit('change');
  }

  view() {
    const v = (r) => ({ id: r.id, leader: r.leader?.name, count: r.participants.length, test: !!r.test, viewers: r.viewers });
    return {
      current: this.current ? { ...v(this.current.raid), startedAt: this.current.startedAt, duration: this.current.duration } : null,
      items: this.items.map(v),
    };
  }

  stop() {
    this.timers.clearTimeout(this.timer);
  }
}
