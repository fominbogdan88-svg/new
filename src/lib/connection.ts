import type { RoomAccess, RoomState } from '../types';

export type ConnStatus = 'connecting' | 'online' | 'offline';

export type Handlers = {
  onState?: (room: RoomState) => void;
  onCreated?: (code: string, hostToken: string, room: RoomState, access?: RoomAccess) => void;
  onJoined?: (teamId: string, slot: number, token: string, room: RoomState) => void;
  onAuthed?: (role: 'host' | 'team', room: RoomState, token?: string, access?: RoomAccess, teamId?: string) => void;
  onError?: (message: string) => void;
  onStatus?: (status: ConnStatus) => void;
};

export class ShowConnection {
  private ws: WebSocket | null = null;
  private url: string;
  private token: string | null;
  private handlers: Partial<Handlers>;
  private closed = false;
  private retry = 0;
  private timer: number | null = null;
  private queue: object[] = [];

  constructor(url: string, token: string | null, handlers: Partial<Handlers>) {
    this.url = url;
    this.token = token;
    this.handlers = handlers;
    this.open();
  }

  private open() {
    if (this.closed) return;
    this.handlers.onStatus?.('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.handlers.onStatus?.('online');
      if (this.token) this.send({ t: 'auth', token: this.token });
      const queued = this.queue.splice(0);
      for (const msg of queued) this.send(msg);
    };
    ws.onmessage = (ev) => {
      let msg: any;
      try { msg = JSON.parse(ev.data); } catch { return; }
      switch (msg.t) {
        case 'state':
          this.handlers.onState?.(msg.room);
          break;
        case 'created': {
          this.token = msg.hostToken;
          const access = msg.joinPassword && msg.adminPassword
            ? { joinPassword: msg.joinPassword, adminPassword: msg.adminPassword }
            : undefined;
          this.handlers.onCreated?.(msg.code, msg.hostToken, msg.room, access);
          break;
        }
        case 'joined':
          this.token = msg.token;
          this.handlers.onJoined?.(msg.teamId, msg.slot, msg.token, msg.publicRoom);
          break;
        case 'authed': {
          if (msg.role === 'host' && msg.token) this.token = msg.token;
          this.handlers.onAuthed?.(
            msg.role,
            msg.publicRoom,
            msg.token || (msg.role === 'host' ? this.token : undefined),
            msg.access,
            msg.teamId,
          );
          break;
        }
        case 'error':
          this.handlers.onError?.(msg.message || 'Ошибка соединения');
          break;
      }
    };
    ws.onclose = () => {
      if (this.closed) return;
      this.handlers.onStatus?.('offline');
      this.retry += 1;
      this.timer = window.setTimeout(() => this.open(), Math.min(1000 * this.retry, 5000));
    };
    ws.onerror = () => { /* onclose handles reconnect */ };
  }

  send(msg: object) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (!this.closed) {
      this.queue.push(msg);
    }
  }

  setToken(token: string) { this.token = token; }

  close() {
    this.closed = true;
    if (this.timer !== null) window.clearTimeout(this.timer);
    try { this.ws?.close(); } catch { /* ignore */ }
    this.ws = null;
  }
}

export const wsUrl = (roomCode: string | null, create = false, deckId?: string) => {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams();
  if (roomCode) params.set('room', roomCode);
  if (create) {
    params.set('create', '1');
    if (deckId) params.set('deck', deckId);
  }
  return `${proto}//${location.host}/ws?${params.toString()}`;
};

export const roomShareUrl = (code: string) =>
  `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;

export const hostShareUrl = (code: string) =>
  `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}&host=1`;

export const adminShareUrl = (code: string) =>
  `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}&admin=1`;
