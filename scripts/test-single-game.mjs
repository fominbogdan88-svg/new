/** Single-game and fixed-team-position regression checks. */
import assert from 'node:assert/strict';
import {
  DECKS,
  createRoom,
  finalPoolIndices,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';
import { fixedSlotOrder, fixedTeamOrder } from '../src/shared/team-order.mjs';
import { GAME_VERSION, ROOM_VERSION } from '../src/shared/version.mjs';

const room = createRoom('SINGLE');
assert.equal(room.deckId, 'zoomer');
assert.deepEqual(Object.keys(DECKS), ['zoomer'], 'only one deck is active');
assert.equal(publicRoom(room).deckTitle, 'Своя игра');
assert.equal(DECKS.zoomer.final.themes.length, 17, 'the complete SIQ final bank is implemented');
assert.equal(finalPoolIndices(DECKS.zoomer).length, 17, 'the elimination pool contains every SIQ final theme');

const host = { role: 'host', token: room.hostToken };
handleAction(room, { t: 'host:set-deck', deckId: 'unknown-deck' }, host);
assert.equal(room.deckId, 'zoomer', 'unknown decks cannot be selected');

const teams = [
  { id: 0, slot: 0, score: 10 },
  { id: 1, slot: 1, score: 999 },
  { id: 2, slot: 2, score: 50 },
];
assert.deepEqual(fixedSlotOrder(teams).map((team) => team.slot), [2, 1, 0]);
assert.deepEqual(fixedTeamOrder(teams).map((team) => team.id), [2, 1, 0]);
teams[0].score = 1000;
teams[1].score = -500;
assert.deepEqual(fixedTeamOrder(teams).map((team) => team.id), [2, 1, 0], 'scores must not move teams');

const legacy = createRoom('OLD12');
legacy.deckId = 'old-deck';
legacy.stage = 'question';
legacy.currentId = 'old-question-id';
legacy.roundIndex = 1;
const migrated = publicRoom(legacy, host);
assert.equal(migrated.deckId, 'zoomer');
assert.equal(migrated.deckTitle, 'Своя игра');
assert.equal(migrated.stage, 'board');
assert.equal(migrated.currentId, null);
assert.equal(migrated.roundIndex, 0);

// A room saved by an older build must switch to the new game immediately,
// keeping teams, scores and passwords but re-drawing a fresh board.
{
  const old = createRoom('OLD-VERSION');
  old.version = 1;
  old.stage = 'question';
  old.roundIndex = 2;
  old.answered = ['old-question'];
  old.currentId = 'stale-id';
  old.teams[0].score = 700;
  old.teams[0].claimed = true;
  old.teams[0].token = 'keep-token';
  const migrated = publicRoom(old, { role: 'host', token: old.hostToken });
  assert.equal(migrated.gameVersion, GAME_VERSION);
  assert.equal(migrated.stage, 'board');
  assert.equal(migrated.roundIndex, 0);
  assert.deepEqual(migrated.answered, []);
  assert.equal(migrated.currentId, null);
  assert.equal(migrated.board.length, 5);
  assert.equal(migrated.teams[0].score, 700);
  assert.equal(migrated.teams[0].token === 'keep-token', false, 'team tokens are never exposed');
  assert.equal(old.version, ROOM_VERSION);
  assert.equal(old.joinPassword.length, 4);
  console.log('✓ old rooms migrate to the new game version without losing teams');
}

console.log('✓ one game named «Своя игра»');
console.log('✓ team positions stay 3 / 2 / 1 after score changes');
console.log('✓ legacy rooms migrate without old question ids');
console.log('\nALL SINGLE-GAME CHECKS PASSED 🎉');
