/**
 * Durable Object: one isolated, durable game room per 5-character code.
 * Uses WebSocket hibernation + storage so 3 phones + a host stay synced
 * with zero servers to maintain on Cloudflare's free tier.
 */
import { createRoom, handleAction, normalizeRoom, publicRoom, randomToken } from '../src/shared/engine.mjs';
import { MAX_MEDIA_BYTES, cleanType, mediaError, mediaParts } from '../src/shared/media.mjs';

// Значение в хранилище Durable Object ограничено 2 МБ, поэтому файл режется.
const CHUNK = 1024 * 1024;

export class GameRoom {
  constructor(state) {
    this.state = state;
    this.room = null;
  }

  async load() {
    if (!this.room) this.room = normalizeRoom(await this.state.storage.get('room'));
    return this.room;
  }

  connectedSlots() {
    const slots = new Set();
    const room = this.room;
    for (const ws of this.state.getWebSockets()) {
      const auth = ws.deserializeAttachment();
      if (auth?.role !== 'team' || auth.slot === null || auth.slot === undefined || !room) continue;
      const team = room.teams.find((item) => item.slot === auth.slot);
      // У команды может быть несколько телефонов: засчитываем любой её токен.
      const known = team && (team.token === auth.token || (Array.isArray(team.members) && team.members.some((member) => member?.token === auth.token)));
      if (team?.claimed && team.id === auth.teamId && known) slots.add(auth.slot);
    }
    return slots;
  }

  broadcast() {
    if (!this.room) return;
    for (const ws of this.state.getWebSockets()) {
      try { ws.send(JSON.stringify({ t: 'state', room: publicRoom(this.room, ws.deserializeAttachment()) })); } catch { /* dead socket */ }
    }
  }

  async media(request, id) {
    const room = await this.load();
    if (request.method === 'GET' && id) {
      const meta = await this.state.storage.get(`media:${id}`);
      if (!meta) return new Response('Файл не найден', { status: 404 });
      const bytes = new Uint8Array(meta.size);
      for (let i = 0; i * CHUNK < meta.size; i += 1) {
        bytes.set(new Uint8Array(await this.state.storage.get(`media:${id}:${i}`)), i * CHUNK);
      }
      const part = mediaParts(bytes, meta.type, request.headers.get('range'));
      return new Response(part.body, { status: part.status, headers: part.headers });
    }
    if (request.method !== 'POST' || id) return Response.json({ error: 'Метод не поддерживается' }, { status: 405 });
    if (!room || request.headers.get('x-host-token') !== room.hostToken) {
      return Response.json({ error: 'Нет прав ведущего' }, { status: 403 });
    }
    if (Number(request.headers.get('content-length')) > MAX_MEDIA_BYTES) {
      return Response.json({ error: 'Файл больше 8 МБ' }, { status: 413 });
    }
    const type = cleanType(request.headers.get('content-type'));
    const buffer = await request.arrayBuffer();
    const error = mediaError(type, buffer.byteLength);
    if (error) return Response.json({ error }, { status: 400 });
    const fileId = randomToken(16);
    for (let i = 0; i * CHUNK < buffer.byteLength; i += 1) {
      await this.state.storage.put(`media:${fileId}:${i}`, buffer.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await this.state.storage.put(`media:${fileId}`, { type, size: buffer.byteLength });
    return Response.json({ url: `/api/media/${room.code}/${fileId}` });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const mediaPath = /^\/api\/media\/[A-Z0-9]{4,8}(?:\/([A-Z0-9]+))?$/.exec(url.pathname);
    if (mediaPath) return this.media(request, mediaPath[1]);
    const code = url.searchParams.get('room');
    const isCreate = url.searchParams.get('create') === '1';
    const room = await this.load();

    if (isCreate && !room) {
      this.room = createRoom(code);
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
      view: isCreate ? 'admin' : null,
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
        room: publicRoom(this.room, server.deserializeAttachment()),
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
    // Пересчитать «на связи» уже с новой ролью этого соединения.
    handleAction(room, { t: 'noop' }, null, this.connectedSlots());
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
