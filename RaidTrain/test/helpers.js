// Test-Hilfen: steuerbare Zeitgeber und Uhr.
export class FakeClock {
  constructor(start = 1_700_000_000_000) {
    this.t = start;
    this.timers = new Map();
    this.seq = 1;
    this.now = () => this.t;
    this.setTimeout = (fn, ms) => {
      const id = this.seq++;
      this.timers.set(id, { at: this.t + Math.max(0, ms || 0), fn });
      return id;
    };
    this.clearTimeout = (id) => { this.timers.delete(id); };
  }
  /** Zeit vorspulen und fällige Zeitgeber (in Reihenfolge) ausführen. */
  advance(ms) {
    const end = this.t + ms;
    for (;;) {
      let next = null;
      for (const [id, tm] of this.timers) if (tm.at <= end && (!next || tm.at < next[1].at)) next = [id, tm];
      if (!next) break;
      this.timers.delete(next[0]);
      this.t = next[1].at;
      next[1].fn();
    }
    this.t = end;
  }
}

export const quietLog = { info() {}, warn() {}, error() {}, debug() {} };
