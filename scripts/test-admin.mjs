/** Admin dashboard actions: answer visibility, scoring, naming and session revocation. */
import assert from 'node:assert/strict';
import { DECKS, createRoom, handleAction, publicRoom } from '../src/shared/engine.mjs';

const room = createRoom('ADMIN', 'zoomer');
const host = { role: 'host', token: room.hostToken };
const act = (auth, msg) => handleAction(room, msg, auth);

const joined = act(null, {
  t: 'join', code: room.code, name: 'Аура', emoji: '🦊', slot: 0, password: room.joinPassword,
});
assert.equal(joined.response.t, 'joined');
const oldToken = joined.response.token;
const team = { role: 'team', token: oldToken, teamId: joined.response.teamId };

act(host, { t: 'host:start' });
const withAnswer = (questions) => {
  const deck = DECKS.zoomer;
  const answered = new Set(deck.rounds.flatMap((round) => round.categories.flatMap((category) =>
    category.questions.filter((question) => question.answer).map((question) => question.id))));
  return questions.find((question) => answered.has(question.id)) || questions[0];
};
const ordinaryQuestion = withAnswer(publicRoom(room, host).board.flatMap((category) => category.questions));
assert.ok(ordinaryQuestion, 'ordinary question available');
act(host, { t: 'host:select', qId: ordinaryQuestion.id });
assert.equal(room.stage, 'question');

assert.equal(act(host, { t: 'host:reveal' }).response, null);
assert.equal(room.answerVisible, true);
assert.equal(act(host, { t: 'host:hide' }).response, null);
assert.equal(room.answerVisible, false);
assert.equal(act(team, { t: 'host:hide' }).response.t, 'error');
console.log('✓ host can toggle the answer; teams cannot');

assert.equal(act(host, { t: 'host:score', teamId: 't1', delta: 125.4 }).response, null);
assert.equal(room.teams[0].score, 125);
assert.equal(act(host, { t: 'host:score', teamId: 't1', delta: 1_000_001 }).response.t, 'error');
assert.equal(room.teams[0].score, 125);
assert.equal(act(team, { t: 'host:score', teamId: 't1', delta: 50 }).response.t, 'error');
console.log('✓ manual scoring is host-only, rounded and bounded');

assert.equal(act(host, { t: 'host:rename-team', teamId: 't1', name: '  Новые Ауры  ' }).response, null);
assert.equal(room.teams[0].name, 'Новые Ауры');
assert.equal(act(host, { t: 'host:rename-team', teamId: 't1', name: ' ' }).response.t, 'error');
assert.equal(act(team, { t: 'host:rename-team', teamId: 't1', name: 'Хак' }).response.t, 'error');
console.log('✓ team names can be changed only by the host');

assert.equal(act(team, { t: 'host:kick-team', teamId: 't1' }).response.t, 'error');
assert.equal(act(host, { t: 'host:kick-team', teamId: 't1' }).response, null);
assert.equal(room.teams[0].claimed, false);
assert.equal(room.teams[0].token, null);
assert.equal(room.teams[0].score, 125, 'kicking must not erase the score');
assert.equal(act(null, { t: 'auth', token: oldToken }).response.t, 'error');
assert.equal(act(team, { t: 'team:buzz' }).response, null);
assert.deepEqual(room.buzzOrder, [], 'revoked sessions cannot buzz');
console.log('✓ kicking revokes the old phone session without deleting scores');

const rejoined = act(null, {
  t: 'join', code: room.code, name: 'Аура 2', emoji: '⚡', slot: 0, password: room.joinPassword,
});
assert.equal(rejoined.response.t, 'joined');
assert.equal(rejoined.response.slot, 0);
assert.notEqual(rejoined.response.token, oldToken);
assert.equal(room.teams[0].score, 125);
const serialized = JSON.stringify(publicRoom(room));
assert.equal(serialized.includes(oldToken), false);
assert.equal(serialized.includes(rejoined.response.token), false);
assert.equal(serialized.includes(room.joinPassword), false);
assert.equal(serialized.includes(room.adminPassword), false);
console.log('✓ freed slot can be rejoined and public state stays private');

console.log('\nALL ADMIN CHECKS PASSED 🛠️');
