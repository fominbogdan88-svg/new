/** SIQ final bank and team-driven elimination checks. */
import assert from 'node:assert/strict';
import {
  DECKS,
  FINAL_POOL_SIZE,
  createRoom,
  finalPoolIndices,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';

const deck = DECKS.zoomer;
const poolSize = FINAL_POOL_SIZE;
const removals = poolSize - 1;
assert.equal(deck.final.themes.length, 17, 'the complete SIQ final bank is present');
assert.equal(poolSize, 10, 'ten themes enter the elimination pool');
assert.equal(finalPoolIndices(deck).length, poolSize, 'the elimination pool holds ten themes');
assert.ok(deck.final.themes.some((theme) => theme.theme === 'Суд Осириса'));
assert.ok(deck.final.themes.some((theme) => theme.theme === 'Хавчик'));
for (const theme of deck.final.themes) {
  assert.ok(theme.theme && theme.question, 'every final bank entry has a theme and question');
  assert.ok('answer' in theme, 'the source answer field is retained, including an empty one');
}
console.log(`✓ 17 SIQ questions in the bank, ${poolSize} themes in the elimination pool`);

const room = createRoom('FINAL-SIQ');
const host = { role: 'host', token: room.hostToken };
const screen = { role: 'screen', view: 'screen', token: null };
const teamAuth = [];
for (let slot = 0; slot < 3; slot += 1) {
  const joined = handleAction(room, {
    t: 'join', slot, password: room.joinPassword, name: `Команда ${slot + 1}`,
  }).response;
  assert.equal(joined.t, 'joined');
  teamAuth.push({ role: 'team', teamId: joined.teamId, token: joined.token });
}

// Enter the final without playing all 241 board questions in this pure test.
room.roundIndex = deck.rounds.length - 1;
room.stage = 'board';
assert.equal(handleAction(room, { t: 'host:next-round' }, host).response, null);
assert.equal(room.stage, 'final-themes');
assert.equal(room.finalThemeOrder.length, poolSize);
assert.equal(room.finalThemeIndex, null);
assert.equal(room.finalTurnSlot, 0, 'team 1 starts');
const initialPool = [...room.finalThemeOrder];
const initialView = publicRoom(room, screen);
assert.equal(initialView.final.themes.length, poolSize);
assert.equal(initialView.final.current, null, 'no final question is exposed during elimination');
assert.ok(!JSON.stringify(initialView).includes(deck.final.themes[0].question));
assert.equal(
  publicRoom(room, host).mediaList.filter((item) => item.key.startsWith('final-zoomer-')).length,
  17,
  'all final bank questions remain available for host media',
);
console.log(`✓ elimination starts with ${poolSize} visible themes and no hidden question`);

// A team cannot act out of turn and cannot issue host commands.
const firstIndex = room.finalThemeOrder[0];
const outOfTurn = handleAction(room, { t: 'team:final-eliminate', index: firstIndex }, teamAuth[2]);
assert.equal(outOfTurn.response.t, 'error');
assert.equal(room.finalThemeOrder.length, poolSize);
const deniedHost = handleAction(room, { t: 'host:final-eliminate', index: firstIndex }, teamAuth[0]);
assert.equal(deniedHost.response.t, 'error');
assert.equal(room.finalThemeOrder.length, poolSize);

// Team 1 removes a theme; the turn moves to team 2.
assert.equal(handleAction(room, { t: 'team:final-eliminate', index: firstIndex }, teamAuth[0]).response, null);
assert.equal(room.finalThemeOrder.length, poolSize - 1);
assert.equal(room.finalTurnSlot, 1);
assert.ok(!room.finalThemeOrder.includes(firstIndex));
assert.ok(room.finalEliminated.includes(firstIndex));
const afterFirst = publicRoom(room, teamAuth[0]);
assert.equal(afterFirst.final.themes.length, poolSize - 1);
assert.ok(!afterFirst.final.themeIndices.includes(firstIndex), 'eliminated theme leaves the public pool');

// The host fallback removes for the current team, not as a direct final selection.
const secondIndex = room.finalThemeOrder[0];
assert.equal(handleAction(room, { t: 'host:final-theme', index: secondIndex }, host).response, null);
assert.equal(room.finalThemeOrder.length, poolSize - 2);
assert.equal(room.stage, 'final-themes', 'host cannot skip the remaining eliminations');
assert.equal(room.finalTurnSlot, 2);
console.log('✓ turns are enforced and eliminated themes disappear');

// Finish the removals using the team whose turn it is.
let actions = 2;
while (room.stage === 'final-themes') {
  const team = room.teams.find((item) => item.slot === room.finalTurnSlot);
  assert.ok(team, 'a claimed team must own the current turn');
  const index = room.finalThemeOrder[0];
  const result = handleAction(room, { t: 'team:final-eliminate', index }, teamAuth[team.slot]);
  assert.equal(result.response, null, result.response?.message);
  actions += 1;
  assert.ok(actions <= removals, `exactly ${removals} themes are removed`);
}
assert.equal(actions, removals);
assert.equal(room.finalThemeOrder.length, 1);
assert.equal(room.finalEliminated.length, removals);
assert.equal(new Set(room.finalEliminated).size, removals);
assert.equal(room.stage, 'final-bets');
assert.equal(room.finalThemeIndex, room.finalThemeOrder[0]);
assert.equal(room.finalTurnSlot, null);
const remainingIndex = room.finalThemeIndex;
assert.ok(!room.finalEliminated.includes(remainingIndex));
assert.equal(publicRoom(room, screen).final.themes.length, 1);
assert.equal(publicRoom(room, screen).final.themeIndices[0], remainingIndex);
console.log(`✓ ${removals} removals leave one theme and transition to betting`);

// Betting, answer privacy, host-only reveal and final scoring still work.
handleAction(room, { t: 'host:score', teamId: 't3', delta: 400 }, host);
assert.equal(handleAction(room, { t: 'team:bet', amount: 250 }, teamAuth[2]).response, null);
assert.equal(room.teams[2].bet, 250);
assert.equal(handleAction(room, { t: 'host:final-open' }, host).response, null);
assert.equal(room.stage, 'final-question');
assert.equal(handleAction(room, { t: 'team:answer', text: 'final-secret' }, teamAuth[2]).response, null);
const beforeReveal = publicRoom(room, screen);
assert.equal(beforeReveal.final.current.answer, null);
assert.ok(!JSON.stringify(beforeReveal).includes('final-secret'));
assert.equal(handleAction(room, { t: 'host:final-reveal' }, host).response, null);
assert.equal(room.stage, 'final-answer');
assert.ok(publicRoom(room, screen).final.current.answer);
assert.equal(handleAction(room, {
  t: 'host:final-verdict', teamId: 't3', verdict: 'correct',
}, host).response, null);
assert.equal(room.teams[2].score, 650);
console.log('✓ bets, private answers, host reveal and final scoring');

handleAction(room, { t: 'host:restart' }, host);
assert.equal(room.stage, 'board');
assert.deepEqual(room.finalThemeOrder, []);
assert.deepEqual(room.finalEliminated, []);
assert.equal(room.finalThemeIndex, null);
assert.equal(room.finalTurnSlot, null);
console.log('✓ restart clears the elimination state');

console.log('\nALL FINAL ELIMINATION CHECKS PASSED 🎄');
