// Schlanker Helix-Client mit automatischer Token-Erneuerung bei HTTP 401.
const HELIX = 'https://api.twitch.tv/helix';

export class Helix {
  constructor({ auth, fetch: f = globalThis.fetch }) {
    this.auth = auth;
    this.fetch = f;
  }

  async request(method, path, body, retried = false) {
    const token = await this.auth.getAccessToken();
    const res = await this.fetch(`${HELIX}${path}`, {
      method,
      headers: {
        'Client-Id': this.auth.tokens.clientId,
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && !retried) {
      await this.auth.refresh();
      return this.request(method, path, body, true);
    }
    let data = null;
    try { data = await res.json(); } catch { /* 204 o. ä. */ }
    if (!res.ok) {
      const err = new Error(data?.message || `Helix ${method} ${path}: HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async getUser(id) {
    const d = await this.request('GET', `/users?id=${encodeURIComponent(id)}`);
    return d?.data?.[0] || null;
  }

  createSubscription(type, version, condition, sessionId) {
    return this.request('POST', '/eventsub/subscriptions', {
      type,
      version,
      condition,
      transport: { method: 'websocket', session_id: sessionId },
    });
  }
}
