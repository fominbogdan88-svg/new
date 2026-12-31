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
  standingsOrder,
  totalScore,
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

// Итоговое табло идёт по местам: победитель сверху, а не в порядке посадки 3 → 2 → 1.
{
  const board = createRoom('STANDINGS');
  const boardHost = { role: 'host', token: board.hostToken };
  handleAction(board, { t: 'host:score', teamId: 't1', delta: 1600 }, boardHost);
  handleAction(board, { t: 'host:score', teamId: 't2', delta: 1000 }, boardHost);
  handleAction(board, { t: 'host:score', teamId: 't3', delta: -1000 }, boardHost);
  const fixedOrder = fixedSlotOrder(publicRoom(board, screen).teams);
  assert.deepEqual(fixedOrder.map((team) => team.id), ['t3', 't2', 't1'],
    'fixed seating order is unchanged');
  assert.deepEqual(standingsOrder(fixedOrder).map((team) => team.id), ['t1', 't2', 't3'],
    'final standings show the winner on top');
  assert.deepEqual(standingsOrder(fixedOrder).map((team) => team.score), [1600, 1000, -1000]);
  // Никто не нажимал кнопку — команды без результата уходят вниз, порядок среди них сохраняется.
  const idle = createRoom('STANDINGS-IDLE');
  handleAction(idle, { t: 'host:score', teamId: 't2', delta: 300 }, { role: 'host', token: idle.hostToken });
  const idleOrder = fixedSlotOrder(publicRoom(idle, screen).teams);
  assert.deepEqual(standingsOrder(idleOrder).map((team) => team.id), ['t2', 't3', 't1']);
  console.log('✓ final standings are ordered by place, not by seating');
}

// Equal top scores share first place; the next team has competition rank 3.
room.teams[1].score = 600;
const tied = resultSummary(fixedSlotOrder(publicRoom(room, screen).teams));
assert.equal(tied.topScore, 600);
assert.deepEqual(tied.winners.map((team) => team.id), ['t2', 't1']);
assert.equal(rankForScore(tied.ranked, 600), 1);
assert.equal(rankForScore(tied.ranked, 500), 3);
assert.deepEqual(fixedSlotOrder(publicRoom(room, screen).teams).map((team) => team.id), ['t3', 't2', 't1']);
console.log('✓ ties share medals without changing fixed team positions');

// Legacy rooms can contain numeric strings. They must still participate in
// standings and manual scoring must perform arithmetic, not concatenation.
const legacy = createRoom('LEGACY_SCORES');
legacy.teams[0].score = '100';
legacy.teams[1].score = '300';
legacy.teams[2].score = '200';
legacy.teams[1].verdict = 'wrong';
const legacyView = publicRoom(legacy, screen);
assert.ok(legacyView.teams.every((team) => typeof team.score === 'number'));
const legacySummary = resultSummary(fixedSlotOrder(legacyView.teams));
assert.equal(legacySummary.topScore, 300);
assert.deepEqual(legacySummary.winners.map((team) => team.id), ['t2']);
assert.equal(rankForScore(legacySummary.ranked, 300), 1);
assert.equal(rankForScore(legacySummary.ranked, 200), 2);
assert.equal(rankForScore(legacySummary.ranked, 100), 3);
handleAction(legacy, { t: 'host:score', teamId: 't1', delta: 50 }, { role: 'host', token: legacy.hostToken });
assert.equal(legacy.teams[0].score, 150);
const directStringSummary = resultSummary([
  { id: 3, score: '200', claimed: false },
  { id: 2, score: '300', claimed: false },
  { id: 1, score: '100', claimed: false },
]);
assert.equal(directStringSummary.topScore, 300);
assert.deepEqual(directStringSummary.winners.map((team) => team.id), [2]);
assert.equal(totalScore(directStringSummary.winners[0]), 300);
console.log('✓ total scores determine winners even for legacy string scores');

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
