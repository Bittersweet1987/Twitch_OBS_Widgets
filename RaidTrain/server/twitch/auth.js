// Twitch-Anmeldung per Knopfdruck ("Device Code Grant Flow" mit fest eingebauter, öffentlicher
// Client-ID): Die App öffnet twitch.tv/activate mit bereits ausgefülltem Code, der Streamer klickt
// "Autorisieren" – fertig. Kein Passwort, keine Weiterleitungs-URL, kein Client-Secret.
// Access- und Refresh-Token werden automatisch erneuert und stündlich validiert (Twitch-Vorgabe).
import { EventEmitter } from 'node:events';
import { readJson, writeJsonAtomic } from '../util.js';

const ID_BASE = 'https://id.twitch.tv/oauth2';
// user:read:chat  -> EventSub channel.chat.message (Chat lesen). channel.raid benötigt keinen Scope.
export const SCOPES = ['user:read:chat'];

export class TwitchAuth extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} o.file          Pfad zur Token-Datei
   * @param {() => string} o.getClientId
   */
  constructor({ file, getClientId, fetch: f = globalThis.fetch, log, now = Date.now }) {
    super();
    this.file = file;
    this.getClientId = getClientId;
    this.fetch = f;
    this.now = now;
    this.log = log || { info() {}, warn() {}, error() {} };
    this.tokens = file ? readJson(file, null) : null;
    this.device = null; // laufende Anmeldung
    this.status = this.tokens ? 'connected' : 'disconnected';
    this.error = null;
    this._refreshing = null;
    this._validateTimer = null;
    this._pollTimer = null;
  }

  get user() {
    return this.tokens?.user || null;
  }

  publicState() {
    return {
      status: this.status, // disconnected | pending | connected | expired | error
      user: this.user,
      error: this.error,
      scopes: this.tokens?.scopes || [],
      expiresAt: this.tokens?.expiresAt || null,
      device: this.device ? {
        userCode: this.device.user_code,
        verificationUri: this.device.verification_uri,
        expiresAt: this.device.expiresAt,
      } : null,
    };
  }

  _setStatus(status, error = null) {
    this.status = status;
    this.error = error;
    this.emit('change', this.publicState());
  }

  _save() {
    if (this.file) writeJsonAtomic(this.file, this.tokens);
  }

  async _post(path, params) {
    const res = await this.fetch(`${ID_BASE}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    let body = null;
    try { body = await res.json(); } catch { /* leer */ }
    return { ok: res.ok, status: res.status, body: body || {} };
  }

  /** Startet die Anmeldung. Liefert die Twitch-Seite (mit vorausgefülltem Code) zum Öffnen. */
  async startDeviceFlow() {
    const clientId = this.getClientId();
    if (!clientId) throw new Error('Es ist keine Twitch Client-ID hinterlegt.');
    this.cancelDeviceFlow(false);
    const r = await this._post('device', { client_id: clientId, scopes: SCOPES.join(' ') });
    if (!r.ok) throw new Error(`Twitch lehnt die Anmeldung ab: ${r.body.message || `HTTP ${r.status}`}`);
    this.device = { ...r.body, expiresAt: this.now() + r.body.expires_in * 1000, clientId };
    this._setStatus('pending');
    this.log.info('Twitch-Anmeldung gestartet – warte auf Bestätigung.');
    this._schedulePoll((r.body.interval || 5) * 1000);
    return this.publicState().device;
  }

  _schedulePoll(ms) {
    clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(() => this._poll().catch((e) => this.log.error(e.message)), ms);
    this._pollTimer.unref?.();
  }

  async _poll() {
    const d = this.device;
    if (!d) return;
    if (this.now() > d.expiresAt) {
      this.device = null;
      this._setStatus(this.tokens ? 'connected' : 'disconnected', 'Die Anmeldung ist abgelaufen. Bitte erneut auf „Mit Twitch anmelden“ klicken.');
      return;
    }
    const r = await this._post('token', {
      client_id: d.clientId,
      scopes: SCOPES.join(' '),
      device_code: d.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (this.device !== d) return; // abgebrochen
    if (r.ok) {
      this.device = null;
      await this._acceptTokens(r.body, d.clientId);
      return;
    }
    const msg = r.body.message || '';
    if (msg === 'authorization_pending') return this._schedulePoll((d.interval || 5) * 1000);
    if (msg === 'slow_down') { d.interval = (d.interval || 5) + 5; return this._schedulePoll(d.interval * 1000); }
    this.device = null;
    this._setStatus(this.tokens ? 'connected' : 'disconnected', msg === 'access_denied' ? 'Die Anmeldung wurde auf Twitch abgelehnt.' : `Anmeldung fehlgeschlagen: ${msg || r.status}`);
  }

  cancelDeviceFlow(emit = true) {
    clearTimeout(this._pollTimer);
    if (this.device) {
      this.device = null;
      if (emit) this._setStatus(this.tokens ? 'connected' : 'disconnected');
    }
  }

  async _acceptTokens(body, clientId) {
    const v = await this._validate(body.access_token);
    if (!v) throw new Error('Token konnte nicht validiert werden.');
    const same = this.tokens?.user?.id === v.user_id;
    this.tokens = {
      clientId,
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      scopes: body.scope || SCOPES,
      expiresAt: this.now() + (body.expires_in || v.expires_in || 3600) * 1000,
      user: { id: v.user_id, login: v.login, displayName: same ? this.tokens.user.displayName : v.login },
    };
    this._save();
    this._setStatus('connected');
    this.log.info(`Twitch verbunden als ${v.login}.`);
    this.emit('connected', this.user);
    this.startValidationLoop();
  }

  async _validate(token) {
    const res = await this.fetch(`${ID_BASE}/validate`, { headers: { Authorization: `OAuth ${token}` } });
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`Validierung fehlgeschlagen (HTTP ${res.status})`);
    return res.json();
  }

  /** Liefert ein gültiges Access-Token (erneuert es bei Bedarf). */
  async getAccessToken() {
    if (!this.tokens) throw new Error('Twitch ist nicht verbunden.');
    if (this.tokens.expiresAt - this.now() < 5 * 60 * 1000) await this.refresh();
    return this.tokens.accessToken;
  }

  /** Erneuert das Token. Parallele Aufrufe teilen sich eine Anfrage. */
  refresh() {
    if (!this._refreshing) this._refreshing = this._doRefresh().finally(() => { this._refreshing = null; });
    return this._refreshing;
  }

  async _doRefresh() {
    const t = this.tokens;
    if (!t?.refreshToken) throw new Error('Kein Refresh-Token vorhanden.');
    const r = await this._post('token', { client_id: t.clientId, grant_type: 'refresh_token', refresh_token: t.refreshToken });
    if (!r.ok) {
      this.log.warn(`Token-Erneuerung abgelehnt: ${r.body.message || r.status}`);
      this._setStatus('expired', 'Die Twitch-Anmeldung ist abgelaufen. Bitte erneut auf „Mit Twitch anmelden“ klicken.');
      this.emit('disconnected');
      throw Object.assign(new Error('Twitch-Anmeldung abgelaufen.'), { status: 401 });
    }
    this.tokens = {
      ...t,
      accessToken: r.body.access_token,
      refreshToken: r.body.refresh_token || t.refreshToken,
      scopes: r.body.scope || t.scopes,
      expiresAt: this.now() + (r.body.expires_in || 3600) * 1000,
    };
    this._save();
    this.log.info('Twitch-Token automatisch erneuert.');
    if (this.status !== 'connected') this._setStatus('connected');
    else this.emit('change', this.publicState());
    return this.tokens.accessToken;
  }

  /** Stündliche Validierung (von Twitch für alle Apps vorgeschrieben). */
  startValidationLoop() {
    clearInterval(this._validateTimer);
    const run = async () => {
      if (!this.tokens) return;
      try {
        const v = await this._validate(this.tokens.accessToken);
        if (!v) await this.refresh();
        else if (this.status !== 'connected' && this.status !== 'pending') this._setStatus('connected');
      } catch (e) {
        this.log.warn(`Validierung: ${e.message}`);
      }
    };
    run();
    this._validateTimer = setInterval(run, 60 * 60 * 1000);
    this._validateTimer.unref?.();
  }

  setDisplayName(name) {
    if (this.tokens?.user && name) {
      this.tokens.user.displayName = name;
      this._save();
      this.emit('change', this.publicState());
    }
  }

  /** Abmelden: Token bei Twitch widerrufen und lokal löschen. */
  async disconnect() {
    this.cancelDeviceFlow(false);
    clearInterval(this._validateTimer);
    const t = this.tokens;
    this.tokens = null;
    this._save();
    this._setStatus('disconnected');
    this.emit('disconnected');
    if (t) {
      try {
        await this._post('revoke', { client_id: t.clientId, token: t.accessToken });
      } catch (e) {
        this.log.warn(`Widerruf fehlgeschlagen: ${e.message}`);
      }
      this.log.info('Von Twitch abgemeldet.');
    }
  }

  stop() {
    clearInterval(this._validateTimer);
    clearTimeout(this._pollTimer);
  }
}
