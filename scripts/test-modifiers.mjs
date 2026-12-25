/** Pure engine checks for the optional «Своя игра» modifiers. */
import assert from 'node:assert/strict';
import { createRoom, handleAction, publicRoom } from '../src/shared/engine.mjs';
import { MODIFIERS, modifiersForRound } from '../src/shared/modifiers.mjs';

const hostAuth = (room) => ({ role: 'host', token: room.hostToken });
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
const setup = (roundIndex, qId) => {
  const room = createRoom('MODS1', 'zoomer');
  const auth = hostAuth(room);
  act(room, auth, { t: 'host:start' });
  room.roundIndex = roundIndex;
  act(room, auth, { t: 'host:select', qId });
  assert.equal(room.stage, 'question');
  return { room, auth };
};

assert.equal(MODIFIERS.length, 10);
assert.deepEqual(modifiersForRound(0).map((m) => m.id), ['risk_free', 'gift', 'ask_points']);
assert.deepEqual(modifiersForRound(1).map((m) => m.id), ['cat_in_bag', 'auction', 'plus_minus', 'swap_scores']);
assert.deepEqual(modifiersForRound(2).map((m) => m.id), ['immunity', 'double', 'speed_bonus']);
console.log('✓ 10 modifiers distributed across three rounds');

// Risk-free: wrong answer costs zero and verdict toggling remains safe.
{
  const { room, auth } = setup(0, 'z1c1q1');
  act(room, auth, { t: 'host:modifier', id: 'risk_free' });
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, 100);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: null });
  assert.equal(room.teams[0].score, 0);
  console.log('✓ Без риска and safe verdict toggling');
}

// Zero is an explicit verdict: it can replace any previous score result safely.
{
  const { room, auth } = setup(0, 'z1c1q1');
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, 100);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'zero' });
  assert.equal(room.teams[0].score, 0);
  assert.equal(room.teams[0].verdict, 'zero');
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, -100);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'zero' });
  assert.equal(room.teams[0].score, 0);
  console.log('✓ explicit zero verdict recalculates scores safely');
}

// Gift and custom points are immediate, visible score changes.
{
  const { room, auth } = setup(0, 'z1c1q2');
  act(room, auth, { t: 'host:modifier', id: 'gift', teamId: 't2' });
  assert.equal(room.teams[1].score, 200);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 400);
  assert.equal(publicRoom(room).modifier.id, 'gift');
  act(room, auth, { t: 'host:close' });
  assert.equal(room.modifier, null);
}
{
  const { room, auth } = setup(0, 'z1c1q3');
  act(room, auth, { t: 'host:modifier', id: 'ask_points', teamId: 't1', amount: -250 });
  assert.equal(room.teams[0].score, -250);
  console.log('✓ Подарок, Попроси очки and modifier reset');
}

// Hard round: sign inversion and score swapping.
{
  const { room, auth } = setup(1, 'z2c1q1');
  room.teams[0].score = 500;
  act(room, auth, { t: 'host:modifier', id: 'plus_minus', teamId: 't1' });
  assert.equal(room.teams[0].score, -500);
}
{
  const { room, auth } = setup(1, 'z2c1q2');
  room.teams[0].score = 500;
  room.teams[1].score = -200;
  room.teams[2].score = 300;
  act(room, auth, { t: 'host:modifier', id: 'swap_scores', teamId: 't1', teamId2: 't3' });
  assert.deepEqual(room.teams.map((team) => team.score), [300, -200, 500]);
  console.log('✓ Плюс на минус and Обмен счётом');
}

// Cat in a bag: only the selected team can buzz, answer, or receive a verdict.
{
  const { room, auth } = setup(1, 'z2c1q3');
  act(room, auth, { t: 'host:modifier', id: 'cat_in_bag', teamId: 't2' });
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 0));
  assert.equal(room.buzzOrder.length, 0);
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 1));
  assert.deepEqual(room.buzzOrder, ['t2']);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 600);
  console.log('✓ Кот в мешке restricts answers and verdicts');
}

// Auction uses its stake instead of the nominal question value.
{
  const { room, auth } = setup(1, 'z2c1q4');
  act(room, auth, { t: 'host:modifier', id: 'auction', teamId: 't2', amount: 750 });
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 750);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, -750);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: null });
  assert.equal(room.teams[1].score, 0);
  console.log('✓ Аукцион and stake-safe toggling');
}

// Balanced round: immunity, double value, and first-buzz bonus.
{
  const { room, auth } = setup(2, 'z3c1q1');
  act(room, auth, { t: 'host:modifier', id: 'immunity', teamId: 't1' });
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'wrong' });
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, 300);
}
{
  const { room, auth } = setup(2, 'z3c1q1');
  act(room, auth, { t: 'host:modifier', id: 'double' });
  act(room, auth, { t: 'host:verdict', teamId: 't1', verdict: 'correct' });
  assert.equal(room.teams[0].score, 600);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' });
  assert.equal(room.teams[1].score, -300);
}
{
  const { room, auth } = setup(2, 'z3c1q3');
  act(room, auth, { t: 'host:modifier', id: 'speed_bonus' });
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 1));
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 1));
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 0));
  assert.equal(room.teams[1].score, 100);
  assert.equal(room.teams[0].score, 0);
  act(room, auth, { t: 'host:verdict', teamId: 't2', verdict: 'correct' });
  assert.equal(room.teams[1].score, 1000);
  console.log('✓ Иммунитет, Удвоение and Бонус за скорость');
}

// Only the host can configure modifiers, and progress locks the selection.
{
  const { room, auth } = setup(0, 'z1c1q1');
  const denied = handleAction(room, { t: 'host:modifier', id: 'risk_free' }, { role: 'team', token: 'bad', teamId: 't1' });
  assert.equal(denied.response.t, 'error');
  act(room, auth, { t: 'host:modifier', id: 'risk_free' });
  handleAction(room, { t: 'team:buzz' }, teamAuth(room, 0));
  const locked = handleAction(room, { t: 'host:modifier', id: 'gift', teamId: 't2' }, auth);
  assert.equal(locked.response.t, 'error');
  console.log('✓ host authorization and modifier locking');
}

console.log('\nALL MODIFIER CHECKS PASSED 🎭');
