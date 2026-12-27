/** Pure engine checks for the six round-specific modifiers and gift events. */
import assert from 'node:assert/strict';
import { DECKS, createRoom, handleAction, publicRoom, questionById } from '../src/shared/engine.mjs';
import { MODIFIERS, modifiersForRound } from '../src/shared/modifiers.mjs';

const hostAuth = (room) => ({ role: 'host', token: room.hostToken });
const screenAuth = { role: 'screen', view: 'screen', token: null };
const teamAuth = (room, slot) => {
  const team = room.teams[slot];
  team.token = `team-token-${slot}`;
  return { role: 'team', token: team.token, teamId: team.id };
};
const act = (room, auth, msg) => {
  const result = handleAction(room, msg, auth);
  assert.notEqual(result.response?.t, 'error', `${msg.t}: ${result.response?.message || 'unexpected error'}`);
  return result;
};
const setupQuestion = (roundIndex, qId, modifier = null, config = {}) => {
  const room = createRoom('MODS1');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  if (modifier) act(room, auth, { t: 'host:modifier', id: modifier, ...config });
  act(room, auth, { t: 'host:select', qId });
  assert.equal(room.stage, 'question');
  return { room, auth };
};
const setupBoard = (roundIndex) => {
  const room = createRoom('MODS1');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  return { room, auth };
};
const nominal = (id) => questionById(DECKS.zoomer, id).value;

assert.equal(MODIFIERS.length, 6);
assert.deepEqual(modifiersForRound(0).map((m) => m.id), ['immunity', 'gift', 'ask_points']);
assert.deepEqual(modifiersForRound(1).map((m) => m.id), ['auction', 'plus_minus']);
assert.deepEqual(modifiersForRound(2).map((m) => m.id), ['gifts']);
assert.deepEqual(MODIFIERS.filter((m) => m.event).map((m) => m.id), ['gift', 'gifts']);
assert.ok(MODIFIERS.filter((m) => !m.event).every((m) => m.target === 'first_buzz'));
console.log('✓ six modifiers distributed across three rounds');

// Ordinary verdicts remain reversible, including an explicit zero.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1');
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, nominal('z1c1q1'));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'zero' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, -nominal('z1c1q1'));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: null });
  assert.equal(room.teams[0].score, 0);
  console.log('✓ ordinary verdict and zero toggling');
}

// A rule chosen on the board is visible when the question opens. Immunity
// belongs to the first buzzer and lasts for the rest of the round.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1', 'immunity');
  const opening = publicRoom(room, screenAuth);
  assert.equal(opening.modifier.id, 'immunity');
  assert.equal(opening.modifier.applied, false);
  assert.ok(opening.question);
  room.teams[1].score = 100;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.immunityTeamId, 't2');
  assert.equal(room.roundModifier.teamId, 't2');
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, 100);
  act(room, auth, { t: 'host:close' });
  assert.equal(room.roundModifier.teamId, 't2');
  act(room, auth, { t: 'host:select', qId: 'z1c1q2' });
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, 100);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 100 + nominal('z1c1q2'));
  act(room, auth, { t: 'host:close' });
  act(room, auth, { t: 'host:next-round' });
  assert.equal(room.roundModifier, null);
  assert.equal(room.immunityTeamId, null);
  console.log('✓ opening notice and first-buzzer round-long immunity');
}

// Попроси очки uses the host-entered amount but never a host-selected team.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1');
  const invalid = handleAction(room, { t: 'host:modifier', id: 'ask_points', amount: 0 }, auth);
  assert.equal(invalid.response.t, 'error');
  act(room, auth, { t: 'host:modifier', id: 'ask_points', teamId: 't1', amount: -250 });
  assert.equal(room.modifier.teamId, undefined);
  assert.equal(room.modifier.applied, false);
  assert.equal(publicRoom(room, screenAuth).modifier.amount, -250);
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -250);
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.modifier.applied, true);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -250);
  assert.equal(room.teams[0].score, 0);
  assert.equal(room.stage, 'question');
  console.log('✓ points request applies once to the first buzzer');
}

// Auction participant and stake belong to the first buzzer, not the host.
{
  const { room, auth } = setupQuestion(1, 'z2c1q4', 'auction', { teamId: 't1', amount: 999 });
  assert.equal(room.modifier.teamId, undefined);
  assert.equal(room.modifier.amount, null);
  const pendingScreen = publicRoom(room, screenAuth);
  assert.equal(pendingScreen.question.value, null);
  assert.equal(pendingScreen.question.valueHidden, true);
  assert.equal(publicRoom(room, { role: 'host', view: 'admin', token: room.hostToken }).question.value, nominal('z2c1q4'));

  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.modifier.teamId, 't2');
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 0));
  assert.deepEqual(room.buzzOrder, ['t2']);
  act(room, teamAuth(room, 1), { t: 'team:answer', text: 'too early' });
  assert.equal(room.teams[1].answer, '');
  const earlyVerdict = handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'correct' }, auth);
  assert.equal(earlyVerdict.response.t, 'error');
  const invalidBet = handleAction(room, { t: 'team:bet', amount: 0 }, teamAuth(room, 1));
  assert.equal(invalidBet.response.t, 'error');

  act(room, teamAuth(room, 1), { t: 'team:auction-bet', amount: 750 });
  assert.equal(room.modifier.betPlaced, true);
  assert.equal(publicRoom(room, screenAuth).question.value, 750);
  act(room, teamAuth(room, 1), { t: 'team:answer', text: 'auction answer' });
  assert.equal(room.teams[1].answer, 'auction answer');
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 750);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, -750);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: null });
  assert.equal(room.teams[1].score, 0);
  console.log('✓ auction assigns its participant on the first buzz and scores the chosen stake');
}

// Плюс на минус flips only the first buzzer's current score, immediately.
{
  const { room, auth } = setupQuestion(1, 'z2c1q1', 'plus_minus', { teamId: 't1' });
  assert.equal(publicRoom(room, screenAuth).modifier.id, 'plus_minus');
  room.teams[1].score = 500;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -500);
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.modifier.applied, true);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -500);
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, -500 + nominal('z2c1q1'));
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: null });
  assert.equal(room.teams[1].score, -500);
  assert.equal(room.stage, 'question');
  console.log('✓ plus-on-minus flips the first buzzer automatically and only once');
}

// Gift remains a standalone event; only its first buzzer receives the value.
{
  const { room, auth } = setupBoard(0);
  act(room, auth, { t: 'host:modifier', id: 'gift', qId: 'z1c1q2' });
  assert.equal(room.stage, 'event');
  assert.equal(room.event.questionId, 'z1c1q2');
  assert.equal(room.event.value, nominal('z1c1q2'));
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  act(room, teamAuth(room, 2), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, nominal('z1c1q2'));
  assert.equal(room.teams[2].score, 0);
  assert.equal(room.event.applied, true);
  act(room, auth, { t: 'host:close-event' });
  assert.equal(room.stage, 'board');
  assert.equal(room.modifier, null);
  act(room, auth, { t: 'host:modifier', id: 'gift', value: 300 });
  assert.equal(room.event.questionId, null);
  assert.equal(room.event.value, 300);
  act(room, auth, { t: 'host:close-event' });
  console.log('✓ gift event awards only the first buzzer and accepts an explicit nominal');
}

// The third round contains only the label-only gifts event.
{
  const { room, auth } = setupBoard(2);
  act(room, auth, { t: 'host:modifier', id: 'gifts' });
  assert.equal(room.stage, 'event');
  assert.equal(room.event.labelOnly, true);
  const before = room.teams.map((team) => team.score);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.deepEqual(room.teams.map((team) => team.score), before);
  act(room, auth, { t: 'host:close-event' });
  assert.equal(room.stage, 'board');
  console.log('✓ gifts is a visible label without score changes');
}

// Round restrictions, host authorization, and progress locking are enforced.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1');
  const denied = handleAction(room, { t: 'host:modifier', id: 'auction' }, { role: 'team', token: 'bad', teamId: 't1' });
  assert.equal(denied.response.t, 'error');
  const wrongRound = handleAction(room, { t: 'host:modifier', id: 'auction' }, auth);
  assert.equal(wrongRound.response.t, 'error');
  act(room, auth, { t: 'host:modifier', id: 'immunity' });
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  const locked = handleAction(room, { t: 'host:modifier', id: 'gift', qId: 'z1c1q2' }, auth);
  assert.equal(locked.response.t, 'error');
  const lockedRule = handleAction(room, { t: 'host:modifier', id: 'ask_points', amount: 100 }, auth);
  assert.equal(lockedRule.response.t, 'error');
  console.log('✓ round restrictions, host authorization, and progress locking');
}

console.log('\nALL MODIFIER CHECKS PASSED 🎭');
