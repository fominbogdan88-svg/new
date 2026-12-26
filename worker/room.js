/**
 * Durable Object: one isolated, durable game room per 5-character code.
 * Uses WebSocket hibernation + storage so 3 phones + a host stay synced
 * with zero servers to maintain on Cloudflare's free tier.
 */
import { createRoom, handleAction, publicRoom } from '../src/shared/engine.mjs';

export class GameRoom {
  constructor(state) {
    this.state = state;
    this.room = null;
  }

  async load() {
    if (!this.room) this.room = await this.state.storage.get('room');
    return this.room;
  }

  connectedSlots() {
    const slots = new Set();
    const room = this.room;
    for (const ws of this.state.getWebSockets()) {
      const auth = ws.deserializeAttachment();
      if (auth?.role !== 'team' || auth.slot === null || auth.slot === undefined || !room) continue;
      const team = room.teams.find((item) => item.slot === auth.slot);
      if (team?.claimed && team.id === auth.teamId && team.token === auth.token) slots.add(auth.slot);
    }
    return slots;
  }

  broadcast() {
    if (!this.room) return;
    const payload = JSON.stringify({ t: 'state', room: publicRoom(this.room) });
    for (const ws of this.state.getWebSockets()) {
      try { ws.send(payload); } catch { /* dead socket */ }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = url.searchParams.get('room');
    const isCreate = url.searchParams.get('create') === '1';
    const room = await this.load();

    if (isCreate && !room) {
      this.room = createRoom(code, url.searchParams.get('deck') || 'zoomer');
      await this.state.storage.put('room', this.room);
    } else if (!room) {
      return new Response('Комната не найдена', { status: 404 });
    } else if (isCreate) {
      return new Response('Этот код уже занят, создайте новый', { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({
      role: isCreate ? 'host' : null,
      token: isCreate ? this.room.hostToken : null,
      teamId: null,
      slot: null,
    });

    if (isCreate) {
      server.send(JSON.stringify({
        t: 'created',
        code: this.room.code,
        hostToken: this.room.hostToken,
        joinPassword: this.room.joinPassword,
        adminPassword: this.room.adminPassword,
        room: publicRoom(this.room),
      }));
    } else {
      server.send(JSON.stringify({ t: 'state', room: publicRoom(this.room) }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const room = await this.load();
    if (!room) return;
    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : String(raw)); } catch { return; }
    const auth = ws.deserializeAttachment() || {};

    if (msg.t === 'create') {
      // `fetch(create=1)` has already created the room and sent `created`.
      // The browser sends the same create message once its socket opens.
      if (auth.role === 'host' && auth.token === room.hostToken) return;
      try { ws.send(JSON.stringify({ t: 'error', message: 'Этот код уже занят, создайте новый.' })); } catch { /* ignore */ }
      return;
    }

    const result = handleAction(room, msg, auth, this.connectedSlots());
    if (result.response?.t === 'error') {
      try { ws.send(JSON.stringify(result.response)); } catch { /* ignore */ }
      return;
    }
    if (result.response?.t === 'joined') {
      ws.serializeAttachment({
        role: 'team',
        token: result.response.token,
        teamId: result.response.teamId,
        slot: result.response.slot,
      });
      ws.send(JSON.stringify({ t: 'joined', ...result.response }));
    }
    if (result.authPatch) {
      ws.serializeAttachment(result.authPatch);
      ws.send(JSON.stringify(result.response));
    }
    await this.state.storage.put('room', room);
    this.broadcast();
  }

  async webSocketClose(ws) {
    const room = await this.load();
    if (!room) return;
    handleAction(room, { t: 'noop' }, null, this.connectedSlots());
    await this.state.storage.put('room', room);
    this.broadcast();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
}
