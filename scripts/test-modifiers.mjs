/** Pure engine checks for room-scoped presets and all six question modifiers. */
import assert from 'node:assert/strict';
import {
  DECKS,
  allQuestions,
  createRoom,
  handleAction,
  publicRoom,
  questionById,
  roundOfQuestion,
} from '../src/shared/engine.mjs';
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
const setupQuestion = (roundIndex, qId, modifierId) => {
  const room = createRoom('MODS1');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  // Test setup only: production has no action that changes this assignment.
  room.modifierAssignments[qId] = modifierId;
  act(room, auth, { t: 'host:select', qId });
  assert.equal(room.stage, 'question');
  assert.equal(room.modifier.id, modifierId);
  return { room, auth };
};
const nominal = (id) => questionById(DECKS.zoomer, id).value;

assert.equal(MODIFIERS.length, 6);
assert.deepEqual(modifiersForRound(0).map((m) => m.id), ['immunity', 'gift', 'ask_points']);
assert.deepEqual(modifiersForRound(1).map((m) => m.id), ['auction', 'plus_minus']);
assert.deepEqual(modifiersForRound(2).map((m) => m.id), ['gifts']);
assert.ok(MODIFIERS.every((m) => m.target === 'first_buzz' && !m.event));
console.log('✓ six modifiers are question modifiers distributed across three rounds');

// Every question receives a valid preset, and normalization never reshuffles it.
{
  const room = createRoom('FIXED1');
  const questions = allQuestions(DECKS.zoomer);
  assert.equal(Object.keys(room.modifierAssignments).length, questions.length);
  for (const question of questions) {
    const round = roundOfQuestion(DECKS.zoomer, question.id);
    assert.ok(modifiersForRound(round).some((m) => m.id === room.modifierAssignments[question.id]));
  }
  const fixed = { ...room.modifierAssignments };
  const host = hostAuth(room);
  const hostView = publicRoom(room, host);
  const screenView = publicRoom(room, screenAuth);
  assert.ok(hostView.board.flatMap((c) => c.questions).every((q) => q.modifier));
  assert.ok(screenView.board.flatMap((c) => c.questions).every((q) => q.modifier === null));
  assert.equal('modifierAssignments' in screenView, false);
  act(room, host, { t: 'host:start' });
  handleAction(room, { t: 'noop' }, host);
  assert.deepEqual(room.modifierAssignments, fixed);
  act(room, host, { t: 'host:restart' });
  assert.deepEqual(room.modifierAssignments, fixed, 'restart must not reshuffle a room');
  const before = room.modifierAssignments['z1c1q1'];
  const denied = handleAction(room, { t: 'host:modifier', id: 'immunity' }, host);
  assert.equal(denied.response.t, 'error');
  assert.equal(room.modifierAssignments['z1c1q1'], before);
  console.log('✓ presets cover every question, stay fixed, and are host-only on the board');
}

// A label-only modifier leaves ordinary reversible verdicts intact.
{
  const { room, auth } = setupQuestion(2, 'z3c1q1', 'gifts');
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, nominal('z3c1q1'));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'zero' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, -nominal('z3c1q1'));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: null });
  assert.equal(room.teams[0].score, 0);
  console.log('✓ ordinary verdict and zero toggling remain reversible');
}

// Immunity belongs to the first buzzer and lasts for the rest of the round.
{
  const room = createRoom('MODS1');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.modifierAssignments['z1c1q1'] = 'immunity';
  room.modifierAssignments['z1c1q2'] = 'immunity';
  act(room, auth, { t: 'host:select', qId: 'z1c1q1' });
  const opening = publicRoom(room, screenAuth);
  assert.equal(opening.modifier.id, 'immunity');
  assert.equal(opening.modifier.applied, false);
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
  console.log('✓ automatic immunity applies to the first buzzer for the round');
}

// ask_points never chooses an amount itself: the player requests it and the
// host either awards exactly that request or explicitly awards nothing.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1', 'ask_points');
  const earlyVerdict = handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'correct' }, auth);
  assert.equal(earlyVerdict.response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, 0);
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.modifier.resolution, 'pending');
  assert.equal(handleAction(room, { t: 'team:ask-points', amount: 250 }, teamAuth(room, 0)).response.t, 'error');
  assert.equal(handleAction(room, { t: 'team:ask-points', amount: 0 }, teamAuth(room, 1)).response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:ask-points', amount: -250 });
  assert.equal(room.modifier.requestedAmount, -250);
  assert.equal(room.teams[1].score, 0);
  assert.equal(publicRoom(room, hostAuth(room)).modifier.requestedAmount, -250);
  assert.equal(handleAction(room, { t: 'host:ask-points', teamId: 't1', decision: 'award' }, auth).response.t, 'error');
  act(room, auth, { t: 'host:ask-points', decision: 'award' });
  assert.equal(room.teams[1].score, -250);
  assert.equal(room.modifier.amount, -250);
  assert.equal(room.modifier.resolution, 'awarded');
  act(room, auth, { t: 'host:ask-points', decision: 'award' });
  assert.equal(room.teams[1].score, -250, 'repeated host award must not duplicate points');
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -250);
  assert.equal(room.teams[0].score, 0);
  console.log('✓ ask_points awards exactly the player request once');
}

// Declining the request is a separate host decision and does not invent points.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1', 'ask_points');
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  act(room, teamAuth(room, 1), { t: 'team:ask-points', amount: 300 });
  act(room, auth, { t: 'host:ask-points', decision: 'none' });
  assert.equal(room.teams[1].score, 0);
  assert.equal(room.modifier.resolution, 'none');
  assert.equal(room.modifier.amount, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, nominal('z1c1q1'));
  console.log('✓ ask_points can be declined without an automatic award');
}

// Auction participant and stake still belong to the first buzzer.
{
  const { room, auth } = setupQuestion(1, 'z2c1q4', 'auction');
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
  console.log('✓ auction behavior is preserved with automatic activation');
}

// Plus-on-minus flips only the first buzzer's current score, immediately.
{
  const { room, auth } = setupQuestion(1, 'z2c1q1', 'plus_minus');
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
  console.log('✓ plus-on-minus behavior is preserved');
}

// Gift is now a question modifier: first buzz awards its nominal, not a verdict.
{
  const { room, auth } = setupQuestion(0, 'z1c1q1', 'gift');
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  act(room, teamAuth(room, 2), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, nominal('z1c1q1'));
  assert.equal(room.teams[2].score, 0);
  assert.equal(room.modifier.applied, true);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, nominal('z1c1q1'));
  console.log('✓ gift awards the question nominal once on the first buzz');
}

// Gifts is a visible question label and leaves ordinary verdicts untouched.
{
  const { room, auth } = setupQuestion(2, 'z3c1q1', 'gifts');
  const before = room.teams.map((team) => team.score);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.deepEqual(room.teams.map((team) => team.score), before);
  assert.equal(publicRoom(room, screenAuth).modifier.labelOnly, true);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, nominal('z3c1q1'));
  console.log('✓ gifts is a question label without changing the score itself');
}

// Saved rooms from the previous protocol keep a usable ask_points state.
{
  const room = createRoom('LEGACY_MOD');
  const auth = hostAuth(room);
  room.stage = 'question';
  room.currentId = 'z1c1q1';
  room.modifier = { id: 'ask_points', amount: 250, applied: false };
  const migrated = publicRoom(room, auth).modifier;
  assert.equal(migrated.resolution, 'pending');
  assert.equal(migrated.requestedAmount, 250);
  assert.equal(migrated.amount, null);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  act(room, auth, { t: 'host:ask-points', decision: 'award' });
  assert.equal(room.teams[0].score, 250);
  console.log('✓ legacy ask_points state migrates without losing its request');
}

console.log('\nALL MODIFIER CHECKS PASSED 🎭');
