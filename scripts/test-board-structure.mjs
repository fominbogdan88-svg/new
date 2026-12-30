/** Regression checks for the weighted 3 × 5 board and absence of modifiers. */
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

// Every room has five distinct themes per round, and no modifier state exists.
for (let index = 0; index < 250; index += 1) {
  const room = createRoom(`BOARD-${index}`);
  for (let roundIndex = 0; roundIndex < 3; roundIndex += 1) {
    const view = publicRoom(atRound(room, roundIndex), host(room));
    assert.equal(view.board.length, CATEGORIES_PER_ROUND);
    assert.equal(new Set(view.board.map((category) => category.id)).size, CATEGORIES_PER_ROUND);
    const questions = view.board.flatMap((category) => category.questions);
    assert.equal(questions.length, activeQuestions(room, deck, roundIndex).length);
    assert.ok(questions.every((question) => Object.keys(question).sort().join(',') === 'id,value'));
  }
}
console.log('✓ 250 rooms: five themes per round and ordinary cells only');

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

// Source instruction cards open with their original text like any other card.
{
  const room = createRoom('SOURCE-CARD');
  room.stage = 'board';
  room.shuffle.categories[0] = [2, 0, 1, 3, 4];
  const card = publicRoom(room, host(room)).board.flatMap((category) => category.questions)[0];
  handleAction(room, { t: 'host:select', qId: card.id }, host(room));
  const opened = publicRoom(room, host(room));
  const original = deck.rounds[0].categories.flatMap((category) => category.questions)
    .find((question) => question.id === card.id);
  assert.equal(opened.question.question, original.question);
  assert.equal(opened.question.answer, original.answer);
  console.log('✓ source cards open normally with their original text');
}

// No modifier vocabulary remains in the shared engine or public UI state.
{
  const engine = readFileSync(new URL('../src/shared/engine.mjs', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../src/components/GameBoard.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(engine, /modifier|immunity|auction|MODIFIER_MAP/i);
  assert.doesNotMatch(board, /data-source-modifier|data-modifier|sourceModifier/i);
  const view = publicRoom(createRoom('CLEAN'), host(createRoom('CLEAN')));
  for (const key of ['modifier', 'modifierOnly', 'roundModifier', 'immunityTeamId', 'event', 'sourceModifier']) {
    assert.equal(key in view, false, `${key} must not be exposed`);
  }
  console.log('✓ no modifier state or markers in engine, board or publicRoom');
}

console.log('\nALL BOARD STRUCTURE CHECKS PASSED ✅');
