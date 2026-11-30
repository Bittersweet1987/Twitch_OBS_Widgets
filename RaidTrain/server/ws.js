// Minimaler, abhängigkeitsfreier WebSocket-Server (RFC 6455) für Overlay und Einstellungsseite.
// Unterstützt Text-/Binärframes, Fragmentierung, Ping/Pong und Close. Nachrichten sind JSON.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD = 1024 * 1024; // 1 MB reicht für alle Steuernachrichten

export function acceptKey(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

/** Baut einen unmaskierten Server-Frame. */
export function encodeFrame(opcode, payload = Buffer.alloc(0), fin = true) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = (fin ? 0x80 : 0) | opcode;
  return Buffer.concat([header, data]);
}

/** Baut einen maskierten Client-Frame (nur für Tests). */
export function encodeClientFrame(opcode, payload, fin = true) {
  const data = Buffer.from(payload);
  const mask = crypto.randomBytes(4);
  const masked = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i & 3];
  const frame = encodeFrame(opcode, masked, fin);
  // Maskenbit setzen und Maske nach dem Längenfeld einfügen
  const lenBytes = frame[1] === 126 ? 2 : frame[1] === 127 ? 8 : 0;
  const head = frame.subarray(0, 2 + lenBytes);
  head[1] |= 0x80;
  return Buffer.concat([head, mask, masked]);
}

/** Zerlegt einen Bytestrom in Frames. */
export class FrameParser {
  constructor() {
    this.buf = Buffer.alloc(0);
  }
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const frames = [];
    for (;;) {
      if (this.buf.length < 2) break;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) break;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) break;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_PAYLOAD)) throw new Error('payload too large');
        len = Number(big);
        off = 10;
      }
      if (len > MAX_PAYLOAD) throw new Error('payload too large');
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < off + maskLen + len) break;
      let payload = Buffer.from(this.buf.subarray(off + maskLen, off + maskLen + len));
      if (masked) {
        const mask = this.buf.subarray(off, off + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      frames.push({ fin: (b0 & 0x80) !== 0, opcode: b0 & 0x0f, masked, payload });
      this.buf = this.buf.subarray(off + maskLen + len);
    }
    return frames;
  }
}

export class WsConnection extends EventEmitter {
  constructor(socket, meta = {}) {
    super();
    this.socket = socket;
    this.meta = meta;
    this.id = crypto.randomBytes(4).toString('hex');
    this.parser = new FrameParser();
    this.fragments = null;
    this.fragOpcode = 0;
    this.open = true;
    this.lastSeen = Date.now();
    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._closed());
    socket.on('error', () => this._closed());
  }
  _onData(chunk) {
    this.lastSeen = Date.now();
    let frames;
    try {
      frames = this.parser.push(chunk);
    } catch {
      this.close(1009, 'too big');
      return;
    }
    for (const f of frames) {
      if (!f.masked) { this.close(1002, 'unmasked'); return; }
      switch (f.opcode) {
        case 0x0: // continuation
          if (!this.fragments) { this.close(1002, 'bad continuation'); return; }
          this.fragments.push(f.payload);
          if (f.fin) {
            const data = Buffer.concat(this.fragments);
            this.fragments = null;
            if (this.fragOpcode === 0x1) this._message(data.toString('utf8'));
          }
          break;
        case 0x1:
        case 0x2:
          if (!f.fin) { this.fragments = [f.payload]; this.fragOpcode = f.opcode; break; }
          if (f.opcode === 0x1) this._message(f.payload.toString('utf8'));
          break;
        case 0x8:
          this._write(encodeFrame(0x8, f.payload.subarray(0, 2)));
          this.socket.end();
          this._closed();
          return;
        case 0x9:
          this._write(encodeFrame(0xa, f.payload));
          break;
        case 0xa:
          break;
        default:
          this.close(1003, 'unsupported');
          return;
      }
    }
  }
  _message(text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (msg && typeof msg === 'object') this.emit('message', msg);
  }
  _write(buf) {
    if (!this.open || this.socket.destroyed) return;
    try { this.socket.write(buf); } catch { this._closed(); }
  }
  send(obj) {
    this._write(encodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
  }
  ping() {
    this._write(encodeFrame(0x9, Buffer.alloc(0)));
  }
  close(code = 1000, reason = '') {
    if (!this.open) return;
    const p = Buffer.alloc(2 + Buffer.byteLength(reason));
    p.writeUInt16BE(code, 0);
    p.write(reason, 2);
    this._write(encodeFrame(0x8, p));
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 1000).unref();
    this._closed();
  }
  _closed() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }
}

/** Führt den HTTP-Upgrade-Handshake durch. Gibt null zurück, wenn die Anfrage ungültig ist. */
export function acceptUpgrade(req, socket, meta) {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return null;
  }
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${acceptKey(key)}`,
    '', '',
  ].join('\r\n'));
  return new WsConnection(socket, meta);
}

/**
 * Verwaltet alle verbundenen Clients nach Rolle ('overlay', 'preview', 'admin'),
 * hält die Verbindungen per Ping am Leben und räumt tote Verbindungen auf.
 */
export class Hub extends EventEmitter {
  constructor({ pingMs = 15000, timeoutMs = 45000 } = {}) {
    super();
    this.clients = new Set();
    this.timer = setInterval(() => this._heartbeat(timeoutMs), pingMs);
    this.timer.unref();
  }
  add(conn) {
    this.clients.add(conn);
    conn.on('message', (msg) => this.emit('message', conn, msg));
    conn.on('close', () => {
      this.clients.delete(conn);
      this.emit('disconnect', conn);
    });
    this.emit('connect', conn);
  }
  _heartbeat(timeoutMs) {
    const now = Date.now();
    for (const c of this.clients) {
      if (now - c.lastSeen > timeoutMs) c.close(1001, 'timeout');
      else c.ping();
    }
  }
  byRole(...roles) {
    return [...this.clients].filter((c) => roles.includes(c.meta.role));
  }
  broadcast(roles, msg) {
    for (const c of this.byRole(...roles)) c.send(msg);
  }
  stop() {
    clearInterval(this.timer);
    for (const c of this.clients) c.close(1001, 'shutdown');
  }
}
