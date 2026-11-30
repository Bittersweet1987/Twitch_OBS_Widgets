// Teilnehmererfassung: Pro eingehendem Raid läuft eine eigene Erfassungsphase.
// Gezählt wird jeder Twitch-Nutzer (per User-ID) genau einmal, der innerhalb des Zeitfensters
// mindestens eine Nachricht im Chat des empfangenden Streamers schreibt.
//
// Überlappende Raids: Schreibt ein Nutzer zum ersten Mal, während mehrere Erfassungen offen sind,
// wird er dem ZULETZT eingegangenen Raid zugeordnet (neue Chatter kommen typischerweise mit dem
// neuesten Raid). Ein Nutzer, der bereits einem zeitlich überlappenden Raid zugeordnet ist, wird
// keinem weiteren zugeordnet – so werden Teilnehmer nie doppelt gezählt oder vermischt.
import { EventEmitter } from 'node:events';

export class CaptureManager extends EventEmitter {
  /**
   * @param {object} o
   * @param {(userId:string, login:string) => boolean} [o.isIgnored]
   * @param {number} [o.graceMs] Wartezeit nach Fensterende für verspätet zugestellte Nachrichten
   */
  constructor({ isIgnored = () => false, graceMs = 1500, now = Date.now, timers = globalThis } = {}) {
    super();
    this.isIgnored = isIgnored;
    this.graceMs = graceMs;
    this.now = now;
    this.timers = timers;
    this.open = new Map(); // id -> session
    this.recent = []; // abgeschlossene Sessions (für Überlappungsprüfung)
  }

  /**
   * Startet eine Erfassung.
   * @param {object} raid { id, leader:{id,login,name}, viewers, ts (Twitch-Zeitstempel), test }
   * @param {number} windowSeconds
   */
  start(raid, windowSeconds) {
    const startedAt = raid.ts ?? this.now();
    const session = {
      id: raid.id,
      leader: raid.leader,
      viewers: raid.viewers || 0,
      test: !!raid.test,
      windowSeconds,
      startedAt,
      endsAt: startedAt + windowSeconds * 1000,
      localEndsAt: this.now() + windowSeconds * 1000,
      participants: new Map(),
      messages: 0,
      ignored: 0,
      late: 0,
    };
    this.open.set(session.id, session);
    // Zeitgeber relativ zur lokalen Uhr (unabhängig von Uhrabweichungen gegenüber Twitch);
    // Nachrichten werden über Twitch-Zeitstempel dem Fenster zugeordnet.
    session.timer = this.timers.setTimeout(() => this.finalize(session.id), windowSeconds * 1000 + this.graceMs);
    this.emit('started', this.view(session));
    return session;
  }

  /** Verarbeitet eine Chatnachricht. Gibt die ID der Session zurück, der der Nutzer neu zugeordnet wurde. */
  onChat(msg) {
    if (!msg?.userId) return null;
    const ts = msg.ts ?? this.now();
    if (this.isIgnored(msg.userId, (msg.login || '').toLowerCase())) {
      for (const s of this.open.values()) if (ts >= s.startedAt && ts <= s.endsAt) s.ignored++;
      return null;
    }
    // Offene Sessions, in deren Fenster die Nachricht liegt (der Raidleader selbst zählt nicht mit).
    const candidates = [...this.open.values()]
      .filter((s) => ts >= s.startedAt && ts <= s.endsAt && s.leader?.id !== msg.userId);
    for (const s of this.open.values()) {
      if (ts >= s.startedAt && ts <= s.endsAt) s.messages++;
      else if (ts > s.endsAt) s.late++;
    }
    if (!candidates.length) return null;

    // Bereits in einer passenden Session? -> nichts tun (Mehrfachnachrichten zählen nicht).
    if (candidates.some((s) => s.participants.has(msg.userId))) return null;

    // Neueste Session zuerst, aber nicht, wenn der Nutzer schon einem überlappenden Raid gehört.
    candidates.sort((a, b) => b.startedAt - a.startedAt);
    for (const s of candidates) {
      if (this._assignedToOverlapping(s, msg.userId)) continue;
      const p = {
        id: msg.userId,
        login: msg.login || '',
        name: msg.name || msg.login || 'Gast',
        color: msg.color || '',
        firstAt: ts,
      };
      s.participants.set(msg.userId, p);
      this.emit('participant', this.view(s), p, s.id);
      return s.id;
    }
    return null;
  }

  _assignedToOverlapping(session, userId) {
    const all = [...this.open.values(), ...this.recent];
    return all.some((o) => o !== session
      && o.participants.has(userId)
      && o.startedAt <= session.endsAt && session.startedAt <= o.endsAt);
  }

  /** Schließt die Erfassung ab und meldet die finale Teilnehmerliste. */
  finalize(id) {
    const s = this.open.get(id);
    if (!s) return null;
    this.timers.clearTimeout(s.timer);
    this.open.delete(id);
    s.closedAt = this.now();
    this.recent.push(s);
    // Abgeschlossene Sessions nur so lange behalten, wie sie sich mit neuen überschneiden können.
    const horizon = this.now() - 10 * 60 * 1000;
    this.recent = this.recent.filter((r) => r.closedAt > horizon).slice(-50);
    const result = {
      id: s.id,
      leader: s.leader,
      viewers: s.viewers,
      test: s.test,
      windowSeconds: s.windowSeconds,
      startedAt: s.startedAt,
      participants: [...s.participants.values()].sort((a, b) => a.firstAt - b.firstAt),
      stats: { messages: s.messages, ignored: s.ignored, late: s.late },
    };
    this.emit('complete', result);
    return result;
  }

  view(s) {
    return {
      id: s.id,
      leader: s.leader,
      viewers: s.viewers,
      test: s.test,
      windowSeconds: s.windowSeconds,
      startedAt: s.startedAt,
      localEndsAt: s.localEndsAt,
      count: s.participants.size,
      recent: [...s.participants.values()].slice(-8).map((p) => p.name),
    };
  }

  list() {
    return [...this.open.values()].map((s) => this.view(s));
  }

  /** Zustand für Neustart-Persistenz. */
  snapshot() {
    return [...this.open.values()].map((s) => ({
      id: s.id, leader: s.leader, viewers: s.viewers, test: s.test, windowSeconds: s.windowSeconds,
      startedAt: s.startedAt, endsAt: s.endsAt, localEndsAt: s.localEndsAt,
      participants: [...s.participants.values()],
    }));
  }

  /** Stellt nach einem Neustart offene Erfassungen wieder her (abgelaufene werden sofort abgeschlossen). */
  restore(list) {
    for (const r of list || []) {
      if (!r?.id || this.open.has(r.id)) continue;
      const s = {
        ...r,
        participants: new Map((r.participants || []).map((p) => [p.id, p])),
        messages: 0, ignored: 0, late: 0,
      };
      this.open.set(s.id, s);
      const remaining = Math.max(0, (r.localEndsAt || 0) - this.now()) + this.graceMs;
      s.timer = this.timers.setTimeout(() => this.finalize(s.id), remaining);
    }
  }

  stop() {
    for (const s of this.open.values()) this.timers.clearTimeout(s.timer);
  }
}
