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

const room = createRoom('SINGLE', 'classic');
assert.equal(room.deckId, 'zoomer', 'a requested old deck must be ignored');
assert.deepEqual(Object.keys(DECKS), ['zoomer'], 'only one deck is active');
assert.equal(publicRoom(room).deckTitle, 'Своя игра');
assert.equal(DECKS.zoomer.final.themes.length, 17, 'the complete SIQ final bank is implemented');
assert.equal(finalPoolIndices(DECKS.zoomer).length, 17, 'the elimination pool contains every SIQ final theme');

const host = { role: 'host', token: room.hostToken };
handleAction(room, { t: 'host:set-deck', deckId: 'classic' }, host);
assert.equal(room.deckId, 'zoomer', 'old clients cannot switch decks');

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
legacy.deckId = 'classic';
legacy.stage = 'question';
legacy.currentId = 'c1c1q1';
legacy.roundIndex = 1;
const migrated = publicRoom(legacy, host);
assert.equal(migrated.deckId, 'zoomer');
assert.equal(migrated.deckTitle, 'Своя игра');
assert.equal(migrated.stage, 'board');
assert.equal(migrated.currentId, null);
assert.equal(migrated.roundIndex, 0);

console.log('✓ one game named «Своя игра»');
console.log('✓ team positions stay 3 / 2 / 1 after score changes');
console.log('✓ legacy rooms migrate without old question ids');
console.log('\nALL SINGLE-GAME CHECKS PASSED 🎉');
