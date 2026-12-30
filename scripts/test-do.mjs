/** Verifies the Cloudflare Durable Object class using a minimal in-memory state mock. */
// Node's undici Response rejects status 101; Cloudflare Workers accepts it.
class MockResponse {
  constructor(body, init = {}) {
    this.status = init.status ?? 200;
    this.webSocket = init.webSocket ?? null;
    this.body = body;
  }
}
globalThis.Response = MockResponse;
globalThis.Request = class {
  constructor(url, init = {}) { this.url = url; this.headers = new Headers(init.headers || {}); }
};

const { GameRoom } = await import('../worker/room.js');
const { DECKS } = await import('../src/shared/engine.mjs');
const questionHasAnswer = (id) => DECKS.zoomer.rounds
  .flatMap((round) => round.categories.flatMap((category) => category.questions))
  .some((question) => question.id === id && Boolean(question.answer));

const makeWs = () => {
  let attachment = null;
  const sent = [];
  return {
    sent,
    send: (data) => sent.push(JSON.parse(data)),
    serializeAttachment: (v) => { attachment = v; },
    deserializeAttachment: () => attachment,
  };
};
globalThis.WebSocketPair = class {
  constructor() { return [makeWs(), makeWs()]; }
};

const store = new Map();
const sockets = [];
const state = {
  storage: {
    get: async (k) => store.get(k) || null,
    put: async (k, v) => { store.set(k, structuredClone(v)); },
  },
  acceptWebSocket: (ws) => sockets.push(ws),
  getWebSockets: () => sockets,
};

const room = new GameRoom(state);
const req = new Request('https://example.com/ws?room=DO123&create=1&deck=zoomer', {
  headers: { Upgrade: 'websocket' },
});
const resp = await room.fetch(req);
if (resp.status !== 101) throw new Error('Expected 101, got ' + resp.status);
const hostWs = sockets[0];
const created = hostWs.sent.find((m) => m.t === 'created');
if (!created || created.code !== 'DO123') throw new Error('created message missing');
console.log('✓ DO created room with host attachment:', hostWs.deserializeAttachment().role);

// The browser sends create once more after the socket opens; DO must ignore it.
const sentBeforeDuplicateCreate = hostWs.sent.length;
await room.webSocketMessage(hostWs, JSON.stringify({ t: 'create', deckId: 'zoomer' }));
if (hostWs.sent.slice(sentBeforeDuplicateCreate).some((m) => m.t === 'error')) {
  throw new Error('duplicate create should be ignored');
}
console.log('✓ DO tolerates the browser duplicate create message');
const ordinaryQuestion = created.room.board.flatMap((category) => category.questions)
  .find((question) => questionHasAnswer(question.id)) || created.room.board.flatMap((category) => category.questions)[0];
if (!ordinaryQuestion) throw new Error('ordinary question missing');

// Phone joins
const phoneWs = makeWs();
sockets.push(phoneWs);
await room.webSocketMessage(phoneWs, JSON.stringify({ t: 'join', code: 'DO123', name: 'Аура', emoji: '🦊', password: created.joinPassword }));
const joined = phoneWs.sent.find((m) => m.t === 'joined');
if (!joined || joined.slot !== 0) throw new Error('join failed');
console.log('✓ DO team joined, slot:', joined.slot);

// Host starts + opens question
await room.webSocketMessage(hostWs, JSON.stringify({ t: 'host:start' }));
await room.webSocketMessage(hostWs, JSON.stringify({ t: 'host:select', qId: ordinaryQuestion.id }));
const q = phoneWs.sent.filter((m) => m.t === 'state').at(-1);
if (q.room.stage !== 'question' || q.room.currentId !== ordinaryQuestion.id) throw new Error('question not synced');
console.log('✓ DO synced question to phone after hibernatable storage load');

// Simulate hibernation: fresh GameRoom instance reading from same storage
const revived = new GameRoom(state);
const ws2 = makeWs();
sockets.push(ws2);
await revived.webSocketMessage(ws2, JSON.stringify({ t: 'auth', token: joined.token }));
const authed = ws2.sent.find((m) => m.t === 'authed');
if (!authed || authed.role !== 'team') throw new Error('re-auth after hibernation failed');
console.log('✓ DO state survives hibernation/restart');

// Team cannot select questions
await revived.webSocketMessage(ws2, JSON.stringify({ t: 'host:select', qId: ordinaryQuestion.id }));
if (!ws2.sent.some((m) => m.t === 'error')) throw new Error('auth check failed in DO');
console.log('✓ DO enforces host authorization');

// Admin revokes a phone session; the old socket must not keep the slot online.
await revived.webSocketMessage(hostWs, JSON.stringify({ t: 'host:kick-team', teamId: joined.teamId }));
const kickedState = phoneWs.sent.filter((m) => m.t === 'state').at(-1).room;
if (kickedState.teams[0].claimed || kickedState.teams[0].connected) {
  throw new Error('kicked team should be disconnected');
}
const staleAuth = makeWs();
sockets.push(staleAuth);
await revived.webSocketMessage(staleAuth, JSON.stringify({ t: 'auth', token: joined.token }));
if (!staleAuth.sent.some((m) => m.t === 'error')) throw new Error('revoked token was accepted');
await revived.webSocketMessage(phoneWs, JSON.stringify({ t: 'team:buzz' }));
const afterOldBuzz = phoneWs.sent.filter((m) => m.t === 'state').at(-1).room;
if (afterOldBuzz.buzzOrder.length !== 0) throw new Error('revoked socket could buzz');
console.log('✓ DO revokes the old phone socket and slot');

// A replacement phone can claim the freed slot and becomes the only online session.
const replacement = makeWs();
sockets.push(replacement);
await revived.webSocketMessage(replacement, JSON.stringify({
  t: 'join', code: 'DO123', name: 'Новая команда', emoji: '⚡', slot: 0, password: created.joinPassword,
}));
const replacementJoined = replacement.sent.find((m) => m.t === 'joined');
if (!replacementJoined || replacementJoined.slot !== 0 || replacementJoined.token === joined.token) {
  throw new Error('replacement could not reclaim the slot');
}
await revived.webSocketMessage(hostWs, JSON.stringify({ t: 'host:rename-team', teamId: joined.teamId, name: 'Обновлённые' }));
const onlineState = replacement.sent.filter((m) => m.t === 'state').at(-1).room;
if (!onlineState.teams[0].connected || onlineState.teams[0].name !== 'Обновлённые') {
  throw new Error('replacement connection was not tracked');
}
console.log('✓ DO tracks only the replacement phone connection');

console.log('\nCLOUDFLARE DO CHECKS PASSED ☁️');
