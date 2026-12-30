/** Pure engine checks for six room presets and replacement-modifier flows. */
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
import { MODIFIER_MAP, MODIFIERS, modifiersForRound } from '../src/shared/modifiers.mjs';

const hostAuth = (room) => ({ role: 'host', token: room.hostToken, view: 'admin' });
const screenAuth = { role: 'screen', view: 'screen', token: null };
const teamAuth = (room, slot) => {
  const team = room.teams[slot];
  if (!team.token) team.token = `team-token-${slot}`;
  return { role: 'team', token: team.token, teamId: team.id };
};
const act = (room, auth, msg) => {
  const result = handleAction(room, msg, auth);
  assert.notEqual(result.response?.t, 'error', `${msg.t}: ${result.response?.message || 'unexpected error'}`);
  return result;
};
const nominal = (id) => questionById(DECKS.zoomer, id).value;

function setupModifier(modifierId) {
  const room = createRoom(`MOD-${modifierId}`);
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  const qId = Object.keys(room.modifierAssignments).find((id) => room.modifierAssignments[id] === modifierId);
  assert.ok(qId, `missing preset ${modifierId}`);
  room.roundIndex = MODIFIER_MAP[modifierId].rounds[0];
  act(room, auth, { t: 'host:select', qId });
  assert.equal(room.stage, 'question');
  assert.equal(room.modifier.id, modifierId);
  assert.equal(room.modifierOnly, true);
  return { room, auth, qId };
}

function setupOrdinary(roundIndex = 0) {
  const room = createRoom(`ORD-${roundIndex}`);
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  const q = DECKS.zoomer.rounds[roundIndex].categories
    .flatMap((category) => category.questions)
    .find((question) => !room.modifierAssignments[question.id]);
  assert.ok(q, `missing ordinary question in round ${roundIndex}`);
  act(room, auth, { t: 'host:select', qId: q.id });
  assert.equal(room.modifier, null);
  assert.equal(room.modifierOnly, false);
  return { room, auth, qId: q.id };
}

assert.equal(MODIFIERS.length, 6);
assert.deepEqual(MODIFIERS.map((modifier) => modifier.id), [
  'immunity', 'gift', 'ask_points', 'auction', 'plus_minus', 'gifts',
]);
assert.deepEqual(modifiersForRound(0).map((modifier) => modifier.id), ['immunity', 'gift', 'ask_points']);
assert.deepEqual(modifiersForRound(1).map((modifier) => modifier.id), ['auction', 'plus_minus']);
assert.deepEqual(modifiersForRound(2).map((modifier) => modifier.id), ['gifts']);
assert.ok(MODIFIERS.every((modifier) => modifier.target === 'first_buzz' && !modifier.event && modifier.replacement));
console.log('✓ exact six-modifier catalog and first-buzzer targeting');

// A room has six assigned questions total, not a modifier on every question.
{
  const room = createRoom('FIXED1');
  const assignments = room.modifierAssignments;
  const entries = Object.entries(assignments);
  assert.equal(entries.length, 6);
  assert.deepEqual(new Set(entries.map(([, id]) => id)), new Set(MODIFIERS.map((modifier) => modifier.id)));
  for (const [questionId, modifierId] of entries) {
    const round = roundOfQuestion(DECKS.zoomer, questionId);
    assert.ok(modifiersForRound(round).some((modifier) => modifier.id === modifierId));
  }
  const hostView = publicRoom(room, hostAuth(room));
  const screenView = publicRoom(room, screenAuth);
  assert.equal(hostView.board.flatMap((category) => category.questions).filter((question) => question.modifier).length, modifiersForRound(room.roundIndex).length);
  assert.ok(screenView.board.flatMap((category) => category.questions).every((question) => question.modifier === null));
  assert.equal('modifierAssignments' in screenView, false);
  const fixed = { ...assignments };
  act(room, hostAuth(room), { t: 'host:start' });
  publicRoom(room, screenAuth);
  act(room, hostAuth(room), { t: 'host:restart' });
  assert.deepEqual(room.modifierAssignments, fixed, 'restart must not reshuffle a room');
  const denied = handleAction(room, { t: 'host:modifier', id: 'immunity' }, hostAuth(room));
  assert.equal(denied.response.t, 'error');
  assert.deepEqual(room.modifierAssignments, fixed);
  console.log('✓ exactly six unique presets; all other questions are ordinary');
}

// Old repeated assignments are migrated to the same unique-six invariant.
{
  const room = createRoom('MIGRATE');
  room.modifierAssignments = Object.fromEntries(allQuestions(DECKS.zoomer).map((question) => {
    const round = roundOfQuestion(DECKS.zoomer, question.id);
    return [question.id, modifiersForRound(round)[0].id];
  }));
  publicRoom(room, screenAuth);
  assert.equal(Object.keys(room.modifierAssignments).length, 6);
  assert.deepEqual(new Set(Object.values(room.modifierAssignments)), new Set(MODIFIERS.map((modifier) => modifier.id)));
  console.log('✓ old repeated assignments migrate to six unique presets');
}

// Opening a preset shows only a notice, never the ordinary question card.
for (const modifier of MODIFIERS) {
  const { room, qId } = setupModifier(modifier.id);
  const ordinary = questionById(DECKS.zoomer, qId);
  const screen = publicRoom(room, screenAuth);
  const admin = publicRoom(room, hostAuth(room));
  for (const view of [screen, admin]) {
    assert.equal(view.modifierOnly, true);
    assert.equal(view.question.modifierOnly, true);
    assert.equal(view.question.question, '');
    assert.equal(view.question.answer, null);
    assert.equal(view.question.category, '');
    assert.equal(view.question.value, null);
    assert.equal(view.question.image, null);
    assert.equal(view.question.audio, null);
    // Media-only SIQ cards have an empty text field; the explicit empty
    // question assertion above is the meaningful leak check for those cards.
    if (ordinary.question) assert.ok(!JSON.stringify(view.question).includes(ordinary.question));
  }
  assert.equal(screen.modifier.revealed, false);
  assert.equal(screen.modifier.id, modifier.id);
  assert.equal(screen.modifier.name, 'Модификатор');
  assert.equal(admin.modifier.id, modifier.id, 'the host can see the private preset');
  assert.equal(admin.mediaList, null, 'ordinary question media labels stay hidden during replacement');
  assert.equal(handleAction(room, { t: 'host:reveal' }, hostAuth(room)).response.t, 'error');
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't1', verdict: 'correct' }, hostAuth(room)).response.t, 'error');
}
console.log('✓ every preset replaces and hides the ordinary question until first buzz');

// Immunity is granted to the first buzzer and survives onto later questions.
{
  const { room, auth } = setupModifier('immunity');
  room.teams[1].score = 100;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.modifier.revealed, true);
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.immunityTeamId, 't2');
  assert.equal(room.roundModifier.teamId, 't2');
  assert.equal(room.teams[1].score, 100);
  act(room, auth, { t: 'host:close' });
  assert.equal(room.roundModifier.teamId, 't2');
  // Use the same room so the round-long immunity remains active.
  const q = DECKS.zoomer.rounds[0].categories.flatMap((category) => category.questions)
    .find((question) => !room.modifierAssignments[question.id] && !room.answered.includes(question.id));
  act(room, auth, { t: 'host:select', qId: q.id });
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, 100);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 100 + nominal(q.id));
  act(room, auth, { t: 'host:close' });
  act(room, auth, { t: 'host:next-round' });
  assert.equal(room.roundModifier, null);
  assert.equal(room.immunityTeamId, null);
  console.log('✓ immunity targets the first buzzer and lasts for the round');
}

// Gift is a fixed 1000-point award, not the old nominal/verdict behavior.
{
  const { room, auth } = setupModifier('gift');
  room.teams[1].score = 500;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  act(room, teamAuth(room, 2), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, 1500);
  assert.equal(room.teams[2].score, 0);
  assert.equal(room.modifier.amount, 1000);
  assert.equal(room.modifier.applied, true);
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' }, auth).response.t, 'error');
  assert.equal(room.teams[1].score, 1500);
  console.log('✓ gift immediately awards exactly 1000 points once');
}

// Plus-on-minus flips only the first buzzer's current score, immediately.
{
  const { room, auth } = setupModifier('plus_minus');
  room.teams[1].score = 500;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -500);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.equal(room.teams[1].score, -500);
  assert.equal(room.teams[0].score, 0);
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'correct' }, auth).response.t, 'error');
  console.log('✓ plus-on-minus flips the first buzzer once without a verdict');
}

// Gifts is only a manual host announcement; it has no app scoring effect.
{
  const { room, auth } = setupModifier('gifts');
  room.teams[0].score = 375;
  const before = room.teams.map((team) => team.score);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  assert.deepEqual(room.teams.map((team) => team.score), before);
  assert.equal(publicRoom(room, screenAuth).modifier.labelOnly, true);
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't1', verdict: 'correct' }, auth).response.t, 'error');
  assert.deepEqual(room.teams.map((team) => team.score), before);
  console.log('✓ gifts is a manual announcement with no score or verdict effect');
}

// The player requests points, but the host independently enters any amount.
{
  const { room, auth } = setupModifier('ask_points');
  room.teams[1].score = 400;
  assert.equal(handleAction(room, { t: 'host:ask-points', decision: 'award', amount: 100 }, auth).response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.modifier.revealed, true);
  assert.equal(room.teams[1].score, 400);
  assert.equal(handleAction(room, { t: 'team:ask-points' }, teamAuth(room, 0)).response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:ask-points' });
  assert.equal(room.modifier.requested, true);
  assert.equal(room.modifier.requestedAmount, null);
  assert.equal(room.teams[1].score, 400);
  act(room, auth, { t: 'host:ask-points', decision: 'transfer', amount: 1234567 });
  assert.equal(room.teams[1].score, 1234967);
  assert.equal(room.modifier.amount, 1234567);
  assert.equal(room.modifier.resolution, 'awarded');
  act(room, auth, { t: 'host:ask-points', decision: 'award', amount: 1234567 });
  assert.equal(room.teams[1].score, 1234967, 'repeated transfer must not duplicate points');
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'correct' }, auth).response.t, 'error');
  console.log('✓ ask_points lets the host transfer an arbitrary amount once');
}

// Declining a request leaves the score completely unchanged.
{
  const { room, auth } = setupModifier('ask_points');
  room.teams[1].score = 275;
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  act(room, teamAuth(room, 1), { t: 'team:ask-points', amount: 300 });
  act(room, auth, { t: 'host:ask-points', decision: 'decline' });
  assert.equal(room.teams[1].score, 275);
  assert.equal(room.modifier.resolution, 'none');
  assert.equal(room.modifier.amount, 0);
  act(room, auth, { t: 'host:ask-points', decision: 'none' });
  assert.equal(room.teams[1].score, 275);
  console.log('✓ declining ask_points does not change the team score');
}

// Auction bets are capped by the current score and open the question afterward.
{
  const { room, auth, qId } = setupModifier('auction');
  room.teams[1].score = 500;
  const pending = publicRoom(room, screenAuth);
  assert.equal(pending.question.question, '');
  assert.equal(pending.question.answer, null);
  act(room, teamAuth(room, 1), { t: 'team:buzz' });
  assert.equal(room.modifier.teamId, 't2');
  assert.equal(room.modifier.revealed, true);
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 0));
  assert.deepEqual(room.buzzOrder, ['t2']);
  act(room, teamAuth(room, 1), { t: 'team:answer', text: 'too early' });
  assert.equal(room.teams[1].answer, '');
  assert.equal(handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'correct' }, auth).response.t, 'error');
  assert.equal(handleAction(room, { t: 'team:auction-bet', amount: 0 }, teamAuth(room, 1)).response.t, 'error');
  assert.equal(handleAction(room, { t: 'team:auction-bet', amount: 501 }, teamAuth(room, 1)).response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:auction-bet', amount: 500 });
  assert.equal(room.modifier.betPlaced, true);
  assert.equal(room.modifier.questionOpen, true);
  assert.equal(room.modifierOnly, false);
  const opened = publicRoom(room, screenAuth);
  assert.equal(opened.question.question, questionById(DECKS.zoomer, qId).question);
  assert.equal(opened.question.value, 500);
  assert.equal(opened.question.answer, null);
  assert.equal(handleAction(room, { t: 'team:auction-bet', amount: 100 }, teamAuth(room, 1)).response.t, 'error');
  act(room, teamAuth(room, 1), { t: 'team:answer', text: 'auction answer' });
  assert.equal(room.teams[1].answer, 'auction answer');
  handleAction(room, { t: 'host:verdict', teamId: 't1', verdict: 'correct' }, auth);
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 1000);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: null });
  assert.equal(room.teams[1].score, 500);
  act(room, auth, { t: 'host:reveal' });
  assert.equal(publicRoom(room, screenAuth).question.answer, questionById(DECKS.zoomer, qId).answer);
  console.log('✓ auction caps the bet, opens the question, and adds/subtracts the bet');
}

// Ordinary questions retain reversible verdicts.
{
  const { room, auth, qId } = setupOrdinary(2);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, nominal(qId));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'zero' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, -nominal(qId));
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: null });
  assert.equal(room.teams[0].score, 0);
  console.log('✓ ordinary verdict and zero toggling remain reversible');
}

// Saved pre-redesign ask_points state remains usable without auto-awarding.
{
  const room = createRoom('LEGACY_MOD');
  const qId = Object.keys(room.modifierAssignments).find((id) => room.modifierAssignments[id] === 'ask_points');
  room.stage = 'question';
  room.currentId = qId;
  room.roundIndex = 0;
  room.modifier = { id: 'ask_points', amount: 250, applied: false };
  const migrated = publicRoom(room, hostAuth(room)).modifier;
  assert.equal(migrated.resolution, 'pending');
  assert.equal(migrated.requestedAmount, 250);
  assert.equal(migrated.amount, null);
  act(room, teamAuth(room, 0), { t: 'team:buzz' });
  act(room, hostAuth(room), { t: 'host:ask-points', decision: 'award', amount: 777 });
  assert.equal(room.teams[0].score, 777);
  console.log('✓ legacy ask_points state migrates to host-entered transfer rules');
}

console.log('\nALL MODIFIER CHECKS PASSED 🎭');
