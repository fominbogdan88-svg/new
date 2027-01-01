/** Access-control checks: team passwords and the separate admin password. */
import assert from 'node:assert/strict';
import { createRoom, handleAction, publicRoom } from '../src/shared/engine.mjs';

const room = createRoom('ACCESS', 'zoomer');
assert.equal(room.joinPassword.length, 4);
assert.equal(room.adminPassword.length, 8);
assert.notEqual(room.joinPassword, room.adminPassword);

const publicJson = JSON.stringify(publicRoom(room));
assert.equal(publicJson.includes(room.joinPassword), false);
assert.equal(publicJson.includes(room.adminPassword), false);
assert.equal(publicJson.includes(room.hostToken), false);
assert.equal(publicRoom(room).joinPasswordRequired, true);
assert.equal(publicRoom(room).adminPasswordRequired, true);
console.log('✓ generated access passwords stay out of public room state');

const join = (password, slot = 0) => handleAction(room, {
  t: 'join', code: room.code, name: `Команда ${slot + 1}`, emoji: '🦊', slot, password,
});
assert.equal(join('WRONG').response.t, 'error');
assert.equal(join('').response.t, 'error');
const joined = join(room.joinPassword);
assert.equal(joined.response.t, 'joined');
assert.ok(joined.response.token);
console.log('✓ team join requires the correct password');

const adminAuth = handleAction(room, { t: 'auth', token: room.adminPassword });
assert.equal(adminAuth.response.t, 'authed');
assert.equal(adminAuth.response.role, 'host');
assert.equal(adminAuth.response.token, room.hostToken);
assert.equal(adminAuth.response.access.joinPassword, room.joinPassword);
assert.equal(adminAuth.authPatch.token, room.hostToken);
const hostAuth = { role: 'host', token: adminAuth.authPatch.token };
const started = handleAction(room, { t: 'host:start' }, hostAuth);
assert.equal(started.response, null);
console.log('✓ admin password authorizes the host remote');

const changed = handleAction(room, {
  t: 'host:set-access', joinPassword: 'TEAM', adminPassword: 'ADMIN',
}, hostAuth);
assert.equal(changed.response, null);
assert.equal(room.joinPassword, 'TEAM');
assert.equal(room.adminPassword, 'ADMIN');
assert.equal(join('OLDPASS', 1).response.t, 'error');
assert.equal(join('TEAM', 1).response.t, 'joined');
assert.equal(handleAction(room, { t: 'auth', token: 'OLDPASS' }).response.t, 'error');
const newAdmin = handleAction(room, { t: 'auth', token: 'ADMIN' });
assert.equal(newAdmin.response.role, 'host');
assert.equal(JSON.stringify(publicRoom(room)).includes('TEAM'), false);
assert.equal(JSON.stringify(publicRoom(room)).includes('ADMIN'), false);
console.log('✓ password rotation works and remains private');

// A room saved before the access feature must not become a password-free backdoor.
const legacy = createRoom('OLD01', 'zoomer');
delete legacy.joinPassword;
delete legacy.adminPassword;
assert.equal(publicRoom(legacy).joinPasswordRequired, true);
assert.equal(publicRoom(legacy).adminPasswordRequired, true);
assert.equal(handleAction(legacy, {
  t: 'join', code: legacy.code, name: 'Старая команда', emoji: '🦊', slot: 0,
}).response.t, 'error');
const recovered = handleAction(legacy, { t: 'auth', token: legacy.hostToken });
assert.equal(recovered.response.t, 'authed');
assert.ok(recovered.response.access.joinPassword);
assert.ok(recovered.response.access.adminPassword);
assert.equal(handleAction(legacy, {
  t: 'join', code: legacy.code, name: 'Новая команда', emoji: '⚡', slot: 0,
  password: recovered.response.access.joinPassword,
}).response.t, 'joined');
console.log('✓ legacy rooms still require a password and recover through host auth');

// Количество участников не ограничено: к занятой команде можно присоединиться
// ещё одним телефоном, а место при этом остаётся тем же.
{
  const multi = createRoom('MULTI', 'zoomer');
  const joinTeam = (slot, name) => handleAction(multi, {
    t: 'join', code: multi.code, name, emoji: '🦊', slot, password: multi.joinPassword,
  }, null).response;
  const first = joinTeam(0, 'Аура');
  const second = joinTeam(1, 'Бета');
  const third = joinTeam(2, 'Гамма');
  assert.ok([first, second, third].every((r) => r.t === 'joined'));
  assert.equal(new Set([first.token, second.token, third.token]).size, 3, 'each seat gets its own token');
  // Все три места заняты — четвёртый телефон без выбора команды получает подсказку.
  const noChoice = joinTeam(undefined, 'Лишний');
  assert.equal(noChoice.t, 'error');
  assert.match(noChoice.message, /выберите/i);
  // А с выбором — присоединяется к выбранной команде дополнительным телефоном.
  const extra = joinTeam(0, 'Друг Ауры');
  assert.equal(extra.t, 'joined');
  assert.equal(extra.teamId, first.teamId, 'the extra phone joins the chosen team');
  assert.equal(extra.slot, 0);
  assert.ok(extra.member, 'the response marks an additional member');
  assert.notEqual(extra.token, first.token, 'the extra phone gets its own token');
  // Ещё один телефон к той же команде — участников сколько угодно.
  const extra2 = joinTeam(0, 'Третий телефон');
  assert.equal(extra2.t, 'joined');
  assert.equal(extra2.teamId, first.teamId);
  assert.equal(multi.teams[0].members.length, 2);
  // Токен участника авторизует как команду, а не как ведущего.
  const memberAuth = handleAction(multi, { t: 'auth', token: extra.token }, null).response;
  assert.equal(memberAuth.t, 'authed');
  assert.equal(memberAuth.role, 'team');
  assert.equal(memberAuth.teamId, first.teamId);
  assert.equal(memberAuth.slot, 0);
  // Участник видит вопросы и может отвечать за команду.
  handleAction(multi, { t: 'host:start' }, { role: 'host', token: multi.hostToken });
  const card = publicRoom(multi, { role: 'host', token: multi.hostToken }).board[0].questions[0];
  handleAction(multi, { t: 'host:select', qId: card.id }, { role: 'host', token: multi.hostToken });
  const memberView = publicRoom(multi, { role: 'team', teamId: first.teamId, token: extra.token });
  assert.ok(memberView.question, 'the extra phone sees the open question');
  assert.equal(handleAction(multi, { t: 'team:answer', text: 'ответ' }, {
    role: 'team', token: extra.token, teamId: first.teamId,
  }).response, null);
  assert.equal(multi.teams[0].answer, 'ответ');
  // В публичном состоянии видно число телефонов, но не токены.
  const view = publicRoom(multi, { role: 'screen', view: 'screen', token: null });
  assert.deepEqual(view.teams.map((team) => team.memberCount), [3, 1, 1]);
  assert.equal(JSON.stringify(view).includes(extra.token), false);
  // Отключение команды снимает и дополнительных участников.
  handleAction(multi, { t: 'host:kick-team', teamId: first.teamId }, { role: 'host', token: multi.hostToken });
  assert.equal(multi.teams[0].members.length, 0);
  assert.equal(multi.teams[0].claimed, false);
  assert.equal(handleAction(multi, { t: 'auth', token: extra.token }, null).response.t, 'error');
  console.log('✓ unlimited participants: extra phones join an occupied team');
}

console.log('\nALL ACCESS CHECKS PASSED 🔐');
