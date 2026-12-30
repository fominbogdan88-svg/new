/** Regression checks: automatic modifiers are disabled; source cards stay ordinary. */
import assert from 'node:assert/strict';
import {
  DECKS,
  activeQuestions,
  createRoom,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';
import { MODIFIERS, modifiersForRound } from '../src/shared/modifiers.mjs';

const hostAuth = (room) => ({ role: 'host', token: room.hostToken, view: 'admin' });
const screenAuth = { role: 'screen', view: 'screen', token: null };
const act = (room, auth, msg) => {
  const result = handleAction(room, msg, auth);
  assert.notEqual(result.response?.t, 'error', `${msg.t}: ${result.response?.message || 'unexpected error'}`);
  return result;
};

assert.equal(MODIFIERS.length, 0);
assert.deepEqual([0, 1, 2].map((round) => modifiersForRound(round)), [[], [], []]);
console.log('✓ automatic modifier catalog is empty');

// No room receives assignments, and every active card opens as an ordinary
// question. This includes all nine source instruction cards when drawn.
for (let roundIndex = 0; roundIndex < 3; roundIndex += 1) {
  const room = createRoom(`ORDINARY-${roundIndex}`);
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  assert.deepEqual(room.modifierAssignments, {});
  for (const question of activeQuestions(room, DECKS.zoomer, roundIndex)) {
    act(room, auth, { t: 'host:select', qId: question.id });
    assert.equal(room.stage, 'question');
    assert.equal(room.modifier, null);
    assert.equal(room.modifierOnly, false);
    const view = publicRoom(room, screenAuth);
    assert.equal(view.modifier, null);
    assert.equal(view.modifierOnly, false);
    assert.equal(view.question.question, question.question);
    assert.equal(view.question.modifierOnly, false);
    act(room, auth, { t: 'host:close' });
  }
}
console.log('✓ every active question opens normally without a modifier');

// A manual modifier action cannot create one.
{
  const room = createRoom('NO-MANUAL-MOD');
  const auth = hostAuth(room);
  const result = handleAction(room, { t: 'host:modifier', id: 'gift' }, auth);
  assert.equal(result.response.t, 'error');
  assert.deepEqual(room.modifierAssignments, {});
  assert.equal(room.modifier, null);
  console.log('✓ manual modifier creation is unavailable');
}

// Ordinary scoring still works and is not affected by removed immunity or
// auction state.
{
  const room = createRoom('ORDINARY-SCORE');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  const question = activeQuestions(room, DECKS.zoomer, 0)
    .find((item) => Number.isFinite(item.value) && item.value > 0);
  assert.ok(question);
  act(room, auth, { t: 'host:select', qId: question.id });
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, question.value);
  assert.equal(room.immunityTeamId, null);
  console.log('✓ ordinary verdict scoring works without modifiers');
}

// Old saved rooms must not resurrect any modifier state.
{
  const room = createRoom('LEGACY-MOD');
  const question = activeQuestions(room, DECKS.zoomer, 0)[0];
  room.stage = 'event';
  room.currentId = question.id;
  room.modifierAssignments = { [question.id]: 'gift' };
  room.modifier = { id: 'gift', revealed: true, applied: true, teamId: 't1' };
  room.modifierOnly = true;
  room.roundModifier = { id: 'immunity', teamId: 't1', revealed: true };
  room.immunityTeamId = 't1';
  room.immunityRound = 0;
  room.event = { id: 'gift', applied: false };
  publicRoom(room, screenAuth);
  assert.equal(room.modifier, null);
  assert.equal(room.modifierOnly, false);
  assert.deepEqual(room.modifierAssignments, {});
  assert.equal(room.roundModifier, null);
  assert.equal(room.immunityTeamId, null);
  assert.equal(room.immunityRound, null);
  assert.equal(room.event, null);
  assert.equal(room.stage, 'board');
  console.log('✓ legacy modifier state is cleared during normalization');
}

console.log('\nALL MODIFIER DISABLE CHECKS PASSED ✅');
