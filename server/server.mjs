/**
 * Local / self-hosted server: static dist/ + real-time WebSocket rooms.
 * Same protocol and game engine as the Cloudflare Worker + Durable Object.
 *
 * Run: npm run build && npm start  (PORT=3000 by default)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createRoom, handleAction, publicRoom, randomToken } from '../src/shared/engine.mjs';
import { MAX_MEDIA_BYTES, cleanType, mediaError, mediaParts } from '../src/shared/media.mjs';
import { GAME_VERSION } from '../src/shared/version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const port = Number(process.env.PORT || 3000);
const host = '0.0.0.0';

const rooms = new Map();
const media = new Map(); // `${room}/${id}` → { type, bytes }

function handleMedia(req, res, code, id) {
  const reply = (status, data) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  const room = rooms.get(code);
  if (req.method === 'GET' && id) {
    const file = media.get(`${code}/${id}`);
    if (!file) return reply(404, { error: 'Файл не найден' });
    const part = mediaParts(file.bytes, file.type, req.headers.range);
    res.writeHead(part.status, part.headers);
    return res.end(part.body);
  }
  if (req.method !== 'POST' || id) return reply(405, { error: 'Метод не поддерживается' });
  if (!room || req.headers['x-host-token'] !== room.hostToken) return reply(403, { error: 'Нет прав ведущего' });
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size <= MAX_MEDIA_BYTES) chunks.push(chunk);
  });
  req.on('end', () => {
    const type = cleanType(req.headers['content-type']);
    const error = mediaError(type, size);
    if (error) return reply(400, { error });
    const fileId = randomToken(16);
    media.set(`${code}/${fileId}`, { type, bytes: Buffer.concat(chunks) });
    reply(200, { url: `/api/media/${code}/${fileId}` });
  });
}
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  // Версия сборки, которая сейчас лежит на сервере: по ней кнопка «Обновить»
  // понимает, что в браузере открыта старая версия игры.
  if (url.pathname === '/api/version') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ version: GAME_VERSION }));
    return;
  }
  const mediaPath = /^\/api\/media\/([A-Z0-9]{4,8})(?:\/([A-Z0-9]+))?$/.exec(url.pathname);
  if (mediaPath) {
    handleMedia(req, res, mediaPath[1], mediaPath[2]);
    return;
  }
  let filePath = path.join(distDir, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname));
  if (!filePath.startsWith(distDir)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Run `npm run build` first — dist/index.html not found.');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'cache-control': ext === '.html' ? 'no-store, no-cache, must-revalidate' : 'public, max-age=300',
  });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const code = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const isCreate = url.searchParams.get('create') === '1';
    const room = rooms.get(code);
    if (!room && !isCreate) {
      ws.send(JSON.stringify({ t: 'error', message: 'Комната не найдена. Создайте новую на экране ведущего.' }));
      ws.close(4004, 'room not found');
      return;
    }
    if (room && isCreate) {
      ws.send(JSON.stringify({ t: 'error', message: 'Этот код уже занят, создайте новый.' }));
      ws.close(4009, 'room already exists');
      return;
    }
    ws.meta = { code, role: null, token: null, teamId: null, slot: null, alive: true };
    wss.emit('connection', ws, req);
  });
});

function connectedSlots(room) {
  const slots = new Set();
  for (const client of wss.clients) {
    const meta = client.meta;
    if (client.readyState !== WebSocket.OPEN || meta?.code !== room.code || meta?.role !== 'team' || meta?.slot == null) continue;
    const team = room.teams.find((item) => item.slot === meta.slot);
    // У команды может быть несколько телефонов: засчитываем любой её токен.
    const known = team && (team.token === meta.token || (Array.isArray(team.members) && team.members.some((member) => member?.token === meta.token)));
    if (team?.claimed && team.id === meta.teamId && known) slots.add(meta.slot);
  }
  return slots;
}

function broadcast(room) {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client.meta?.code === room.code) {
      // Каждому соединению — только то, что положено его роли.
      client.send(JSON.stringify({ t: 'state', room: publicRoom(room, client.meta) }));
    }
  }
}

wss.on('connection', (ws) => {
  const initialRoom = rooms.get(ws.meta.code);
  if (initialRoom) ws.send(JSON.stringify({ t: 'state', room: publicRoom(initialRoom) }));

  ws.on('pong', () => { ws.meta.alive = true; });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    const auth = { role: ws.meta.role, view: ws.meta.view, token: ws.meta.token, teamId: ws.meta.teamId };

    if (msg.t === 'create') {
      const existing = rooms.get(ws.meta.code);
      if (existing) {
        // Cloudflare creates on the socket handshake; ignore the client's
        // duplicate create message when this is that same host socket.
        if (ws.meta.role === 'host' && ws.meta.token === existing.hostToken) return;
        ws.send(JSON.stringify({ t: 'error', message: 'Этот код уже занят, создайте новый.' }));
        return;
      }
      const fresh = createRoom(ws.meta.code || undefined);
      rooms.set(fresh.code, fresh);
      ws.meta.code = fresh.code;
      ws.meta = { code: fresh.code, role: 'host', view: 'admin', token: fresh.hostToken, teamId: null, slot: null, alive: true };
      ws.send(JSON.stringify({
        t: 'created', code: fresh.code, hostToken: fresh.hostToken,
        joinPassword: fresh.joinPassword, adminPassword: fresh.adminPassword,
        room: publicRoom(fresh, ws.meta),
      }));
      return;
    }

    const room = rooms.get(ws.meta.code);
    if (!room) {
      ws.send(JSON.stringify({ t: 'error', message: 'Комната не найдена' }));
      return;
    }
    const result = handleAction(room, msg, auth, connectedSlots(room));
    if (result.response?.t === 'error') {
      ws.send(JSON.stringify(result.response));
      return;
    }
    if (result.response?.t === 'joined') {
      ws.meta.role = 'team';
      ws.meta.token = result.response.token;
      ws.meta.teamId = result.response.teamId;
      ws.meta.slot = result.response.slot;
      ws.send(JSON.stringify({ t: 'joined', ...result.response }));
    }
    if (result.authPatch) {
      Object.assign(ws.meta, result.authPatch);
      ws.send(JSON.stringify(result.response));
    }
    // Пересчитать «на связи» уже с новой ролью этого соединения.
    handleAction(room, { t: 'noop' }, null, connectedSlots(room));
    broadcast(room);
  });

  ws.on('close', () => {
    const room = rooms.get(ws.meta.code);
    if (!room) return;
    handleAction(room, { t: 'noop' }, null, connectedSlots(room));
    broadcast(room);
  });
});

const timer = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.meta?.alive === false) { ws.terminate(); continue; }
    ws.meta.alive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 25000);

server.listen(port, host, () => {
  console.log(`СВОЯ ИГРА → http://${host}:${port}`);
  console.log(`WebSocket  → ws://${host}:${port}/ws`);
});

process.on('SIGTERM', () => { clearInterval(timer); server.close(); wss.close(); });
