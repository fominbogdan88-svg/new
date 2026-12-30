/**
 * Cloudflare Worker entry point.
 * - /ws  → Durable Object (GameRoom) holding live game state + WebSockets
 * - else → static built React app via Workers Assets (dist/)
 */
import { GameRoom } from './room.js';
import { GAME_VERSION } from '../src/shared/version.mjs';

export { GameRoom };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }
      const code = (url.searchParams.get('room') || '').toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(code)) {
        return new Response('Invalid room code', { status: 400 });
      }
      const id = env.GAME_ROOM.idFromName(code);
      return env.GAME_ROOM.get(id).fetch(request);
    }
    if (url.pathname === '/api/version') {
      return new Response(JSON.stringify({ version: GAME_VERSION }), {
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    }
    const media = /^\/api\/media\/([A-Z0-9]{4,8})(?:\/[A-Z0-9]+)?$/.exec(url.pathname);
    if (media) {
      return env.GAME_ROOM.get(env.GAME_ROOM.idFromName(media[1])).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
