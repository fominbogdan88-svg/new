/** WebSocket smoke test for the admin dashboard actions on the local server. */
import { WebSocket } from 'ws';
import { DECKS, randomToken } from '../src/shared/engine.mjs';
import { fixedSlotOrder } from '../src/shared/team-order.mjs';
import { resultSummary } from '../src/shared/results.mjs';

const url = process.env.WS_URL || 'ws://127.0.0.1:3000/ws';
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const open = (suffix = '') => new Promise((resolve, reject) => {
  const ws = new WebSocket(url + suffix);
  ws.on('open', () => resolve(ws));
  ws.on('error', reject);
});
const waitFor = (ws, predicate, label, ms = 4000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    ws.off('message', onMessage);
    reject(new Error(`timeout waiting for ${label}`));
  }, ms);
  const onMessage = (raw) => {
    const message = JSON.parse(String(raw));
    if (!predicate(message)) return;
    clearTimeout(timer);
    ws.off('message', onMessage);
    resolve(message);
  };
  ws.on('message', onMessage);
});
const send = (ws, message) => ws.send(JSON.stringify(message));
const action = async (ws, message, predicate, label) => {
  const pending = waitFor(ws, predicate, label);
  send(ws, message);
  return pending;
};

const code = randomToken(5);
const host = await open(`?room=${code}&create=1&deck=zoomer`);
const createdPending = waitFor(host, (message) => message.t === 'created', 'created');
send(host, { t: 'create', deckId: 'zoomer' });
const created = await createdPending;

const phone = await open(`?room=${code}`);
const joinedPending = waitFor(phone, (message) => message.t === 'joined', 'phone join');
send(phone, {
  t: 'join', code, name: 'Аура', emoji: '🦊', slot: 0, password: created.joinPassword,
});
const joined = await joinedPending;
assert(joined.slot === 0, 'phone did not join slot 0');

await action(host, { t: 'host:start' }, (message) => message.t === 'state' && message.room.stage === 'board', 'start');
const questionHasAnswer = (id) => DECKS.zoomer.rounds
  .flatMap((round) => round.categories.flatMap((category) => category.questions))
  .some((question) => question.id === id && Boolean(question.answer));
const ordinaryQuestion = created.room.board.flatMap((category) => category.questions)
  .find((question) => questionHasAnswer(question.id)) ||
  created.room.board.flatMap((category) => category.questions)[0];
assert(ordinaryQuestion, 'ordinary question available');
await action(host, { t: 'host:select', qId: ordinaryQuestion.id }, (message) => message.t === 'state' && message.room.stage === 'question', 'question');
await action(host, { t: 'host:reveal' }, (message) => message.t === 'state' && message.room.answerVisible, 'reveal');
const hidden = await action(host, { t: 'host:hide' }, (message) => message.t === 'state' && !message.room.answerVisible, 'hide');
assert(hidden.room.stage === 'question', 'hide changed the stage');
console.log('✓ server reveal/hide toggle');

await action(host, { t: 'host:score', teamId: joined.teamId, delta: 125 }, (message) => message.t === 'state' && message.room.teams[0].score === 125, 'score');
await action(host, { t: 'host:rename-team', teamId: joined.teamId, name: 'Новые Ауры' }, (message) => message.t === 'state' && message.room.teams[0].name === 'Новые Ауры', 'rename');
console.log('✓ server scoring and rename');

const kicked = await action(host, { t: 'host:kick-team', teamId: joined.teamId }, (message) => message.t === 'state' && !message.room.teams[0].claimed, 'kick');
assert(!kicked.room.teams[0].connected, 'kicked phone is still marked online');
assert(kicked.room.buzzOrder.length === 0, 'unexpected buzz before revocation');
console.log('✓ server revokes the old phone connection');

// Reproduce the reported screen: all slots are unclaimed, but the host scored them.
await action(host, { t: 'host:score', teamId: 't1', delta: 475 }, (message) => message.t === 'state' && message.room.teams[0].score === 600, 'manual score t1');
await action(host, { t: 'host:score', teamId: 't2', delta: 500 }, (message) => message.t === 'state' && message.room.teams[1].score === 500, 'manual score t2');
const manualState = await action(host, { t: 'host:score', teamId: 't3', delta: 500 }, (message) => message.t === 'state' && message.room.teams[2].score === 500, 'manual score t3');
assert(manualState.room.teams.every((team) => !team.claimed), 'manual scoring unexpectedly claimed a phone slot');
assert(manualState.room.teams.every((team) => team.manuallyScored), 'manual scoring was not preserved in public state');
const manualSummary = resultSummary(fixedSlotOrder(manualState.room.teams));
assert(manualSummary.topScore === 600, 'manual top score is incorrect');
assert(manualSummary.winners.length === 1 && manualSummary.winners[0].id === 't1', 'manual winner is incorrect');
console.log('✓ server includes manually scored unclaimed teams in final standings');

const stale = await open(`?room=${code}`);
const staleError = waitFor(stale, (message) => message.t === 'error', 'stale token rejection');
send(stale, { t: 'auth', token: joined.token });
await staleError;
const replacement = await open(`?room=${code}`);
const replacementJoinedPending = waitFor(replacement, (message) => message.t === 'joined', 'replacement join');
send(replacement, {
  t: 'join', code, name: 'Аура 2', emoji: '⚡', slot: 0, password: created.joinPassword,
});
const replacementJoined = await replacementJoinedPending;
assert(replacementJoined.slot === 0 && replacementJoined.token !== joined.token, 'replacement did not reclaim slot');
console.log('✓ server rejects stale token and allows slot rejoin');

// Дополнительный телефон к уже занятой команде (участников сколько угодно).
const extra = await open(`?room=${code}`);
const extraPending = waitFor(extra, (message) => message.t === 'joined', 'extra phone join');
send(extra, {
  t: 'join', code, name: 'Друг Ауры', emoji: '🐸', slot: 0, password: created.joinPassword,
});
const extraJoined = await extraPending;
assert(extraJoined.teamId === joined.teamId, 'extra phone joined another team');
assert(extraJoined.member === true, 'extra phone was not marked as a member');
assert(extraJoined.token !== replacementJoined.token, 'extra phone reused the main token');
const withMember = await action(host, { t: 'host:rename-team', teamId: 't1', name: 'Аура и друг' },
  (message) => message.t === 'state' && message.room.teams[0].name === 'Аура и друг', 'rename after extra join');
assert(withMember.room.teams[0].memberCount >= 2, 'extra phone is not counted in public state');
console.log('✓ server lets extra phones join an occupied team');

for (const ws of [host, phone, stale, replacement, extra]) ws.close();
console.log('\nALL ADMIN WEBSOCKET CHECKS PASSED 🎉');
process.exit(0);
