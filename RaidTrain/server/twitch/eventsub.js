// EventSub-WebSocket-Client: empfängt eingehende Raids (channel.raid mit to_broadcaster_user_id)
// und Chatnachrichten (channel.chat.message). Kümmert sich um Keepalive-Überwachung,
// session_reconnect, Wiederverbindung mit Backoff und Duplikaterkennung über message_id.
import { EventEmitter } from 'node:events';
import { LruSet } from '../util.js';

export const EVENTSUB_URL = 'wss://eventsub.wss.twitch.tv/ws?keepalive_timeout_seconds=30';

export class EventSubClient extends EventEmitter {
  /**
   * @param {object} o
   * @param {import('./helix.js').Helix} o.helix
   * @param {() => ({id:string}|null)} o.getUser
   * @param {typeof WebSocket} [o.WebSocketImpl]
   */
  constructor({ helix, getUser, WebSocketImpl = globalThis.WebSocket, log, url = EVENTSUB_URL, timers = globalThis }) {
    super();
    this.helix = helix;
    this.getUser = getUser;
    this.WS = WebSocketImpl;
    this.url = url;
    this.timers = timers;
    this.log = log || { info() {}, warn() {}, error() {}, debug() {} };
    this.ws = null;
    this.sessionId = null;
    this.keepaliveMs = 30000;
    this.watchdog = null;
    this.retryTimer = null;
    this.retries = 0;
    this.running = false;
    this.seen = new LruSet(2000);
    this.state = 'stopped'; // stopped | connecting | subscribing | connected | reconnecting | error
    this.error = null;
    this.lastEventAt = null;
  }

  publicState() {
    return { state: this.state, error: this.error, sessionId: this.sessionId, lastEventAt: this.lastEventAt };
  }

  _setState(state, error = null) {
    this.state = state;
    this.error = error;
    this.emit('state', this.publicState());
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.retries = 0;
    this._connect(this.url);
  }

  stop() {
    this.running = false;
    this.timers.clearTimeout(this.watchdog);
    this.timers.clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.ws = null;
    this.sessionId = null;
    if (ws) try { ws.close(1000); } catch { /* egal */ }
    this._setState('stopped');
  }

  restart() {
    this.stop();
    this.start();
  }

  _connect(url, isReconnect = false) {
    this._setState(isReconnect ? 'reconnecting' : 'connecting');
    let ws;
    try {
      ws = new this.WS(url);
    } catch (e) {
      this._scheduleRetry(`Verbindung fehlgeschlagen: ${e.message}`);
      return;
    }
    const previous = this.ws;
    this.ws = ws;
    ws.onmessage = (ev) => this._onMessage(ws, ev.data, previous);
    ws.onclose = (ev) => this._onClose(ws, ev.code, ev.reason);
    ws.onerror = () => { /* onclose folgt */ };
  }

  _armWatchdog() {
    this.timers.clearTimeout(this.watchdog);
    // Twitch sendet spätestens alle keepalive_timeout Sekunden eine Nachricht. Etwas Puffer.
    this.watchdog = this.timers.setTimeout(() => {
      this.log.warn('Keine Keepalive-Nachricht von Twitch erhalten – verbinde neu.');
      this._dropAndRetry('Keepalive-Zeitüberschreitung');
    }, this.keepaliveMs + 10000);
  }

  _dropAndRetry(reason) {
    const ws = this.ws;
    this.ws = null;
    this.sessionId = null;
    if (ws) try { ws.close(4000); } catch { /* egal */ }
    this._scheduleRetry(reason);
  }

  _scheduleRetry(reason) {
    this.timers.clearTimeout(this.watchdog);
    if (!this.running) return;
    const delay = Math.min(60000, 1000 * 2 ** Math.min(this.retries, 6));
    this.retries++;
    this._setState('reconnecting', reason);
    this.log.warn(`EventSub getrennt (${reason}). Neuer Versuch in ${Math.round(delay / 1000)} s.`);
    this.timers.clearTimeout(this.retryTimer);
    this.retryTimer = this.timers.setTimeout(() => this._connect(this.url), delay);
  }

  async _onMessage(ws, raw, previous) {
    if (ws !== this.ws) return; // veraltete Verbindung
    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString()); } catch { return; }
    const meta = msg.metadata || {};
    const type = meta.message_type;
    this._armWatchdog();

    if (meta.message_id && !this.seen.addIfNew(meta.message_id)) {
      this.log.debug(`Doppelte Nachricht ignoriert: ${meta.message_id}`);
      return;
    }

    switch (type) {
      case 'session_welcome': {
        const s = msg.payload.session;
        this.keepaliveMs = (s.keepalive_timeout_seconds || 30) * 1000;
        const wasReconnect = !!previous && previous !== ws;
        this.sessionId = s.id;
        this._armWatchdog();
        if (wasReconnect && this._reconnecting) {
          // Abos wurden von Twitch übernommen; alte Verbindung schließen.
          this._reconnecting = false;
          try { previous.close(1000); } catch { /* egal */ }
          this.retries = 0;
          this._setState('connected');
          this.log.info('EventSub-Verbindung übergeben (session_reconnect).');
          return;
        }
        await this._subscribe(ws);
        break;
      }
      case 'session_keepalive':
        break;
      case 'session_reconnect': {
        const url = msg.payload.session.reconnect_url;
        this.log.info('Twitch fordert Wiederverbindung an.');
        this._reconnecting = true;
        this._connect(url, true);
        break;
      }
      case 'notification':
        this.lastEventAt = Date.now();
        this._dispatch(meta, msg.payload);
        break;
      case 'revocation': {
        const sub = msg.payload.subscription;
        this.log.warn(`Abo widerrufen: ${sub.type} (${sub.status})`);
        this._setState('error', `Twitch hat das Abo "${sub.type}" widerrufen (${sub.status}).`);
        this.emit('revoked', sub);
        break;
      }
      default:
        break;
    }
  }

  async _subscribe(ws) {
    const user = this.getUser();
    if (!user) {
      this._setState('error', 'Kein Twitch-Benutzer.');
      return;
    }
    this._setState('subscribing');
    const subs = [
      // Nur EINGEHENDE Raids: Bedingung auf to_broadcaster_user_id = eigener Kanal.
      ['channel.raid', '1', { to_broadcaster_user_id: user.id }],
      ['channel.chat.message', '1', { broadcaster_user_id: user.id, user_id: user.id }],
    ];
    try {
      for (const [type, version, condition] of subs) {
        if (ws !== this.ws) return;
        await this.helix.createSubscription(type, version, condition, this.sessionId);
      }
      if (ws !== this.ws) return;
      this.retries = 0;
      this._setState('connected');
      this.log.info('EventSub verbunden: Raids und Chat werden empfangen.');
    } catch (e) {
      if (ws !== this.ws) return;
      this.log.error(`EventSub-Abo fehlgeschlagen: ${e.message}`);
      if (e.status === 401 || e.status === 403) {
        this._setState('error', `Abo abgelehnt (${e.message}). Bitte Twitch neu verbinden.`);
        this.running = false;
        try { ws.close(1000); } catch { /* egal */ }
        return;
      }
      this._dropAndRetry(`Abo fehlgeschlagen: ${e.message}`);
    }
  }

  _dispatch(meta, payload) {
    const type = meta.subscription_type || payload.subscription?.type;
    const ev = payload.event || {};
    const ts = Date.parse(meta.message_timestamp) || Date.now();
    const me = this.getUser();
    if (type === 'channel.raid') {
      this.emit('raid', {
        eventId: meta.message_id,
        ts,
        fromId: ev.from_broadcaster_user_id,
        fromLogin: ev.from_broadcaster_user_login,
        fromName: ev.from_broadcaster_user_name,
        toId: ev.to_broadcaster_user_id,
        viewers: Number(ev.viewers) || 0,
        meId: me?.id,
      });
    } else if (type === 'channel.chat.message') {
      this.emit('chat', {
        ts,
        broadcasterId: ev.broadcaster_user_id,
        userId: ev.chatter_user_id,
        login: ev.chatter_user_login,
        name: ev.chatter_user_name,
        color: ev.color || '',
        text: ev.message?.text || '',
      });
    }
  }

  _onClose(ws, code, reason) {
    if (ws !== this.ws) return; // alte Verbindung nach Reconnect – egal
    this.ws = null;
    this.sessionId = null;
    if (!this.running) return;
    const why = {
      4001: 'Client hat gesendet', 4002: 'Pong fehlte', 4003: 'Verbindung ungenutzt',
      4004: 'Reconnect-Grace abgelaufen', 4005: 'Netzwerk-Timeout', 4006: 'Netzwerkfehler', 4007: 'Ungültige Reconnect-URL',
    }[code] || `Code ${code}${reason ? `: ${reason}` : ''}`;
    this._scheduleRetry(why);
  }
}
