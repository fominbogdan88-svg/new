/** Manual scores, final standings, ties, medals and fixed slot positions. */
import assert from 'node:assert/strict';
import {
  createRoom,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';
import { fixedSlotOrder } from '../src/shared/team-order.mjs';
import {
  isTeamWithResult,
  rankForScore,
  resultSummary,
} from '../src/shared/results.mjs';

const screen = { role: 'screen', view: 'screen', token: null };
const room = createRoom('MANUAL');
const host = { role: 'host', token: room.hostToken };

// This is the reported case: nobody joined, but the host awarded every score.
for (const [teamId, delta] of [['t1', 600], ['t2', 500], ['t3', 500]]) {
  assert.equal(handleAction(room, { t: 'host:score', teamId, delta }, host).response, null);
}
assert.ok(room.teams.every((team) => !team.claimed && !team.connected));
const view = publicRoom(room, screen);
const ordered = fixedSlotOrder(view.teams);
assert.deepEqual(ordered.map((team) => team.id), ['t3', 't2', 't1']);
const summary = resultSummary(ordered);
assert.deepEqual(summary.ranked.map((team) => team.id), ['t3', 't2', 't1']);
assert.equal(summary.topScore, 600);
assert.deepEqual(summary.winners.map((team) => team.id), ['t1']);
assert.equal(rankForScore(summary.ranked, 600), 1);
assert.equal(rankForScore(summary.ranked, 500), 2);
assert.ok(summary.ranked.every(isTeamWithResult));
console.log('✓ manually awarded scores are ranked without phone connections');

// Equal top scores share first place; the next team has competition rank 3.
room.teams[1].score = 600;
const tied = resultSummary(fixedSlotOrder(publicRoom(room, screen).teams));
assert.equal(tied.topScore, 600);
assert.deepEqual(tied.winners.map((team) => team.id), ['t2', 't1']);
assert.equal(rankForScore(tied.ranked, 600), 1);
assert.equal(rankForScore(tied.ranked, 500), 3);
assert.deepEqual(fixedSlotOrder(publicRoom(room, screen).teams).map((team) => team.id), ['t3', 't2', 't1']);
console.log('✓ ties share medals without changing fixed team positions');

// An entirely untouched game has no fabricated zero-point winner.
const empty = createRoom('EMPTY');
const emptySummary = resultSummary(fixedSlotOrder(publicRoom(empty, screen).teams));
assert.equal(emptySummary.topScore, null);
assert.deepEqual(emptySummary.winners, []);
assert.ok(emptySummary.ranked.every((team) => !isTeamWithResult(team)));

// A manual score that returns to zero still identifies a participating slot.
handleAction(empty, { t: 'host:score', teamId: 't1', delta: 100 }, { role: 'host', token: empty.hostToken });
handleAction(empty, { t: 'host:score', teamId: 't1', delta: -100 }, { role: 'host', token: empty.hostToken });
const zeroManual = resultSummary(fixedSlotOrder(publicRoom(empty, screen).teams));
assert.equal(zeroManual.topScore, 0);
assert.deepEqual(zeroManual.winners.map((team) => team.id), ['t1']);

// Claimed teams with zero points are a genuine all-zero tie, not an empty game.
for (const team of empty.teams) team.claimed = true;
const allZero = resultSummary(fixedSlotOrder(publicRoom(empty, screen).teams));
assert.equal(allZero.topScore, 0);
assert.equal(allZero.winners.length, 3);
assert.ok(allZero.ranked.every((team) => rankForScore(allZero.ranked, team.score) === 1));
console.log('✓ empty, manually scored zero and all-zero tie states are distinct');

handleAction(empty, { t: 'host:restart' }, { role: 'host', token: empty.hostToken });
assert.ok(empty.teams.every((team) => team.score === 0 && !team.manuallyScored));
console.log('✓ restart clears manual participation flags');

console.log('\nALL RESULT CHECKS PASSED 🏆');
