/** Regression checks for the weighted 3 × 5 board with modifiers disabled. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORIES_PER_ROUND,
  DECKS,
  activeQuestions,
  createRoom,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';

const deck = DECKS.zoomer;
const host = (room) => ({ role: 'host', token: room.hostToken, view: 'admin' });
const atRound = (room, roundIndex) => ({ ...room, roundIndex });

// Every room has five distinct themes, but no automatic modifier assignments.
for (let index = 0; index < 250; index += 1) {
  const room = createRoom(`BOARD-${index}`);
  assert.deepEqual(room.modifierAssignments, {});
  for (let roundIndex = 0; roundIndex < 3; roundIndex += 1) {
    const view = publicRoom(atRound(room, roundIndex), host(room));
    assert.equal(view.board.length, CATEGORIES_PER_ROUND);
    assert.equal(new Set(view.board.map((category) => category.id)).size, CATEGORIES_PER_ROUND);
    const questions = view.board.flatMap((category) => category.questions);
    assert.equal(questions.length, activeQuestions(room, deck, roundIndex).length);
    assert.ok(questions.every((question) => question.modifier === null));
  }
}
console.log('✓ 250 rooms: five themes per round and no automatic modifiers');

// A source-theme in the reserve must not be openable from a stale client.
{
  const room = createRoom('RESERVE');
  room.stage = 'board';
  const playableIds = new Set(activeQuestions(room, deck, 0).map((question) => question.id));
  const reserved = deck.rounds[0].categories.flatMap((category) => category.questions)
    .find((question) => !playableIds.has(question.id));
  assert.ok(reserved, 'the source bank has a reserve question');
  handleAction(room, { t: 'host:select', qId: reserved.id }, host(room));
  assert.equal(room.currentId, null, 'reserve questions cannot be opened');
  assert.equal(room.stage, 'board');
  console.log('✓ reserve questions cannot be opened from a stale board');
}

// Put a known source instruction card on the board deterministically. The
// source flag is public to every role, but there is no automatic modifier.
function roomWithSourceCard(code) {
  const room = createRoom(code);
  room.stage = 'board';
  room.shuffle.categories[0] = [2, 0, 1, 3, 4];
  return room;
}
{
  const room = roomWithSourceCard('PHONE-MARKERS');
  room.teams[0].token = 'phone-token';
  const viewer = { role: 'team', teamId: 't1', token: 'phone-token' };
  const hostView = publicRoom(room, host(room));
  const phoneView = publicRoom(room, viewer);
  const sourceCards = (view) => view.board.flatMap((category) => category.questions)
    .filter((question) => question.sourceModifier);
  assert.ok(sourceCards(hostView).length > 0);
  assert.deepEqual(
    sourceCards(phoneView).map((question) => question.id),
    sourceCards(hostView).map((question) => question.id),
  );
  assert.ok(phoneView.board.flatMap((category) => category.questions).every((question) => question.modifier === null));
  assert.equal('modifierAssignments' in phoneView, false);
  console.log('✓ source cards have the same neutral marker data for host and phones');
}

// Opening a source instruction card shows its original text and never creates
// an app modifier or hides the question behind a replacement card.
{
  const room = roomWithSourceCard('SOURCE-CARD');
  const card = publicRoom(room, host(room)).board.flatMap((category) => category.questions)
    .find((question) => question.sourceModifier);
  assert.ok(card);
  handleAction(room, { t: 'host:select', qId: card.id }, host(room));
  const opened = publicRoom(room, host(room));
  assert.equal(opened.question.sourceModifier, true);
  assert.equal(opened.question.modifierOnly, false);
  assert.equal(opened.question.question, deck.rounds[0].categories
    .flatMap((category) => category.questions).find((question) => question.id === card.id).question);
  assert.equal(room.modifier, null);
  assert.equal(room.modifierOnly, false);
  console.log('✓ source instruction cards open normally with their original text');
}

// The common-screen component must not resurrect colored automatic markers.
{
  const source = readFileSync(new URL('../src/components/GameBoard.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-source-modifier/);
  assert.match(source, /bg-transparent/);
  assert.doesNotMatch(source, /data-modifier=/);
  assert.doesNotMatch(source, /modifierDotClasses/);
  console.log('✓ common-screen source markers are neutral dots, not colored modifier badges');
}

console.log('\nALL BOARD STRUCTURE CHECKS PASSED ✅');
