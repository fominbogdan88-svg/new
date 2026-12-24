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

console.log('\nALL ACCESS CHECKS PASSED 🔐');
