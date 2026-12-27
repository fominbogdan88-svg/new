/** End-to-end protocol smoke test: host + 3 phones on the local server. */
import { WebSocket } from 'ws';
import { randomToken } from '../src/shared/engine.mjs';

const url = 'ws://127.0.0.1:3000/ws';
const waitFor = (ws, pred, label, ms = 4000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`timeout waiting for ${label}`)), ms);
  const onMsg = (raw) => {
    const msg = JSON.parse(String(raw));
    if (pred(msg)) { clearTimeout(timer); ws.off('message', onMsg); resolve(msg); }
  };
  ws.on('message', onMsg);
});
const open = (suffix = '') => new Promise((resolve, reject) => {
  const ws = new WebSocket(url + suffix);
  ws.on('open', () => resolve(ws));
  ws.on('error', reject);
});
const send = (ws, obj) => ws.send(JSON.stringify(obj));
const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); };

const code = randomToken(5);
const host = await open(`?room=${code}&create=1&deck=zoomer`);
const createdP = waitFor(host, (m) => m.t === 'created', 'created');
send(host, { t: 'create', deckId: 'zoomer' });
const created = await createdP;
assert(created.code.length === 5, '5-char room code');
console.log('✓ room created:', created.code, 'deck:', created.room.deckId);

// The admin password is a separate credential, not a public room value.
const admin = await open(`?room=${created.code}`);
const adminAuthP = waitFor(admin, (m) => m.t === 'authed' && m.role === 'host', 'admin auth');
send(admin, { t: 'auth', token: created.adminPassword });
const adminAuth = await adminAuthP;
assert(adminAuth.token === created.hostToken, 'admin auth returns host token');
assert(adminAuth.access.joinPassword === created.joinPassword, 'admin auth returns private access');
console.log('✓ separate admin password authorizes host controls');

const rejectedPhone = await open(`?room=${created.code}`);
const rejectedP = waitFor(rejectedPhone, (m) => m.t === 'error', 'wrong team password');
send(rejectedPhone, { t: 'join', code: created.code, name: 'Чужие', emoji: '🦊', slot: 0, password: 'WRONG' });
await rejectedP;
rejectedPhone.close();
console.log('✓ wrong team password is rejected');

const phones = [];
for (let i = 0; i < 3; i++) {
  const p = await open(`?room=${created.code}`);
  const joinedP = waitFor(p, (m) => m.t === 'joined', 'joined ' + i);
  send(p, { t: 'join', code: created.code, name: `Команда ${i + 1}`, emoji: ['🦊','⚡','🐼'][i], slot: i, password: created.joinPassword });
  const j = await joinedP;
  assert(j.slot === i, 'slot matches');
  phones.push({ ws: p, teamId: j.teamId, token: j.token });
}
console.log('✓ 3 phones joined');

const adminScoreP = waitFor(host, (m) => m.t === 'state' && m.room.teams[0].score === 50, 'admin score change');
send(admin, { t: 'host:score', teamId: phones[0].teamId, delta: 50 });
await adminScoreP;
console.log('✓ admin can change team score');

const startedP = waitFor(host, (m) => m.t === 'state' && m.room.stage === 'board' && m.room.teams.filter((t) => t.claimed).length === 3, 'board');
send(admin, { t: 'host:start' });
const started = await startedP;
assert(started.room.stage === 'board', 'stage board');
console.log('✓ show started');

const qId = 'z1c1q4';
const qStateP = waitFor(phones[2].ws, (m) => m.t === 'state' && m.room.stage === 'question', 'question');
send(admin, { t: 'host:select', qId });
const qState = await qStateP;
assert(qState.room.currentId === qId, 'question opened on phones');
const modifierId = qState.room.modifier?.id || null;
const buzzedP = waitFor(host, (m) => m.t === 'state' && m.room.buzzOrder.length === 1, 'buzz');
const answeredP = waitFor(host, (m) => m.t === 'state' && m.room.teams[2].answer === 'Я тебя могну', 'answer relayed');
send(phones[2].ws, { t: 'team:buzz' });
send(phones[2].ws, { t: 'team:answer', text: 'Я тебя могну' });
const buzzed = await buzzedP;
assert(buzzed.room.buzzOrder[0] === phones[2].teamId, 'buzz order correct');
const answered = await answeredP;
assert(answered.room.teams[2].answer === 'Я тебя могну', 'answer relayed');
console.log('✓ phone buzz + typed answer reached host');

// The preset is intentionally random. Decline an ask_points request here so
// this generic flow can exercise ordinary scoring for every possible preset.
if (modifierId === 'ask_points') {
  const requestP = waitFor(host, (m) => m.t === 'state' && m.room.modifier?.requestedAmount === 100, 'points request');
  send(phones[2].ws, { t: 'team:ask-points', amount: 100 });
  await requestP;
  const declinedP = waitFor(host, (m) => m.t === 'state' && m.room.modifier?.resolution === 'none', 'decline points request');
  send(host, { t: 'host:ask-points', decision: 'none' });
  await declinedP;
}

send(host, { t: 'host:reveal' });
await waitFor(host, (m) => m.t === 'state' && m.room.answerVisible, 'reveal');
let closed;
if (modifierId === 'gift') {
  // A gift replaces the ordinary verdict value and was awarded on the buzz.
  assert(answered.room.teams[2].score === 400, 'gift nominal was not awarded');
  send(host, { t: 'host:close' });
  closed = await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'board' && m.room.answered.includes(qId), 'close');
  console.log('✓ reveal and automatic gift scoring, close');
} else {
  send(host, { t: 'host:verdict', teamId: phones[2].teamId, verdict: 'correct' });
  const scored = await waitFor(phones[2].ws, (m) => m.t === 'state' && m.room.teams[2].score === 400, 'score +400');
  assert(scored.room.teams[2].score === 400, '400 awarded');
  send(host, { t: 'host:verdict', teamId: phones[2].teamId, verdict: null }); // toggle off
  const untoggled = await waitFor(host, (m) => m.t === 'state' && m.room.teams[2].score === 0, 'toggle off');
  assert(untoggled.room.teams[2].score === 0, 'removing the verdict restores the score without repeated scoring');
  const zeroP = waitFor(host, (m) => m.t === 'state' && m.room.teams[2].score === 0 && m.room.teams[2].verdict === 'zero', 'zero verdict');
  send(host, { t: 'host:verdict', teamId: phones[2].teamId, verdict: 'zero' });
  await zeroP;
  const reAwardP = waitFor(host, (m) => m.t === 'state' && m.room.teams[2].score === 400 && m.room.teams[2].verdict === 'correct', 're-award');
  send(host, { t: 'host:verdict', teamId: phones[2].teamId, verdict: 'correct' });
  await reAwardP;
  send(host, { t: 'host:close' });
  closed = await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'board' && m.room.answered.includes(qId), 'close');
  console.log('✓ reveal, verdict, toggle-safe scoring, close');
}
assert(closed.room.answered.length === 1, 'question marked answered');

// Auth / reconnect check
const recon = await open(`?room=${created.code}`);
const authedP = waitFor(recon, (m) => m.t === 'authed' && m.role === 'team', 'reauth');
send(recon, { t: 'auth', token: phones[2].token });
const authed = await authedP;
assert(authed.publicRoom.teams[2].score === 400, 'reconnected team sees score');
console.log('✓ session token reconnect');

// Team cannot issue host commands
send(phones[0].ws, { t: 'host:select', qId: 'z1c1q1' });
const denied = await waitFor(phones[0].ws, (m) => m.t === 'error', 'permission error');
assert(/прав/.test(denied.message), 'host command denied');
console.log('✓ host authorization enforced');

// Jump to final: mark rest of round1 answered via host actions would be long;
// drive through final stages by answering all remaining questions programmatically
const { DECKS } = await import('../src/shared/engine.mjs');
const deck = DECKS[created.room.deckId];
const alreadyDone = new Set([qId]);
for (let round = 0; round < 3; round++) {
  if (round > 0) {
    await waitFor(host, (m) => m.t === 'state' && m.room.roundIndex === round && m.room.stage === 'board', `round ${round}`);
  }
  for (const c of deck.rounds[round].categories) {
    for (const q of c.questions) {
      if (alreadyDone.has(q.id)) continue;
      alreadyDone.add(q.id);
      send(host, { t: 'host:select', qId: q.id });
      await waitFor(host, (m) => m.t === 'state' && m.room.currentId === q.id, 'select ' + q.id);
      send(host, { t: 'host:close' });
      await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'board' && m.room.answered.includes(q.id), 'close ' + q.id);
    }
  }
  send(host, { t: 'host:next-round' });
  console.log(`✓ round ${round + 1} completed`);
}

let finalState = await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'final-themes', 'final themes');
assert(finalState.room.finalThemeIndex === null, 'elimination starts without a selected theme');
assert(finalState.room.final.themes.length === 16, '16 themes enter the elimination pool');
for (let remaining = 16; remaining > 1; remaining -= 1) {
  const turnSlot = finalState.room.final.turnSlot;
  const index = finalState.room.final.themeIndices[0];
  const nextState = waitFor(host, (m) => m.t === 'state' && (
    m.room.stage === 'final-bets' || m.room.final.themes.length === remaining - 1
  ), `elimination ${remaining - 1}`);
  send(phones[turnSlot].ws, { t: 'team:final-eliminate', index });
  finalState = await nextState;
}
assert(finalState.room.stage === 'final-bets', 'one remaining theme opens betting');
assert(finalState.room.final.themes.length === 1, 'only one theme remains');
send(phones[2].ws, { t: 'team:bet', amount: 250 });
const betState = await waitFor(host, (m) => m.t === 'state' && m.room.teams[2].bet === 250, 'bet');
assert(betState.room.teams[2].bet === 250, 'bet accepted');
send(host, { t: 'host:final-open' });
await waitFor(phones[2].ws, (m) => m.t === 'state' && m.room.stage === 'final-question', 'final question');
send(phones[2].ws, { t: 'team:answer', text: 'ответ на оставшуюся новогоднюю тему' });
send(host, { t: 'host:final-reveal' });
await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'final-answer', 'final answer');
send(host, { t: 'host:final-verdict', teamId: phones[2].teamId, verdict: 'correct' });
const finalScored = await waitFor(phones[2].ws, (m) => m.t === 'state' && m.room.teams[2].score === 650, 'final +250');
assert(finalScored.room.teams[2].score === 650, 'final bet applied');
send(host, { t: 'host:finish' });
await waitFor(host, (m) => m.t === 'state' && m.room.stage === 'results', 'results');
console.log('✓ final bets, verdict, results');

send(host, { t: 'host:restart' });
const restarted = await waitFor(phones[0].ws, (m) => m.t === 'state' && m.room.stage === 'board' && m.room.teams.every((t) => t.score === 0), 'restart');
assert(restarted.room.answered.length === 0, 'restart cleared board');
console.log('✓ restart');

console.log('\nALL CHECKS PASSED 🎉');
for (const ws of [host, admin, recon, ...phones.map((p) => p.ws)]) ws.close();
process.exit(0);
