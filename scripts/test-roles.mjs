/** Разделение ролей: что видят ведущий, общий экран и телефоны; медиа. */
import assert from 'node:assert/strict';
import { DECKS, createRoom, handleAction, publicRoom } from '../src/shared/engine.mjs';
import { mediaError, mediaParts } from '../src/shared/media.mjs';

const room = createRoom('ROLES', 'zoomer');
const host = { role: 'host', token: room.hostToken };
const act = (msg, auth = host) => handleAction(room, msg, auth);
const join = (slot) => {
  const r = act({ t: 'join', slot, name: `T${slot}`, password: room.joinPassword }, null).response;
  return { role: 'team', teamId: r.teamId, token: r.token };
};
const a = join(0);
const b = join(1);
const screen = act({ t: 'auth', token: room.joinPassword, view: 'screen' }, null).authPatch;
assert.equal(screen.role, 'screen');
assert.equal(act({ t: 'host:start' }, screen).response.t, 'error');

act({ t: 'host:start' });
const withAnswer = (questions) => {
  const deck = DECKS.zoomer;
  const answered = new Set(deck.rounds.flatMap((round) => round.categories.flatMap((category) =>
    category.questions.filter((question) => question.answer).map((question) => question.id))));
  return questions.find((question) => answered.has(question.id)) || questions[0];
};
const ordinaryQuestion = withAnswer(publicRoom(room, host).board.flatMap((category) => category.questions));
assert.ok(ordinaryQuestion, 'ordinary question available');
act({ t: 'host:select', qId: ordinaryQuestion.id });
act({ t: 'team:answer', text: 'secret-a' }, a);
for (const viewer of [screen, { ...host, view: 'screen' }, b, null]) {
  const view = publicRoom(room, viewer);
  assert.ok(!JSON.stringify(view).includes('secret-a'));
  assert.equal(view.question?.answer ?? null, null);
  assert.equal(view.mediaList, null);
}
assert.equal(publicRoom(room, a).teams[0].answer, 'secret-a');
assert.equal(publicRoom(room, host).teams[0].answer, 'secret-a');
assert.ok(publicRoom(room, host).question.answer);
assert.equal(publicRoom(room, null).question, null);
act({ t: 'host:reveal' });
assert.ok(publicRoom(room, screen).question.answer);
act({ t: 'team:answer', text: 'late' }, a);
assert.equal(room.teams[0].answer, 'secret-a');
console.log('✓ answers stay with the host; no edits after reveal');

act({ t: 'host:set-media', key: ordinaryQuestion.id, kind: 'image', url: '/media/a.jpg' });
act({ t: 'host:set-media', key: ordinaryQuestion.id, kind: 'audio', url: 'https://example.com/a.mp3' });
assert.equal(publicRoom(room, screen).question.image, '/media/a.jpg');
assert.equal(publicRoom(room, b).question.audio, 'https://example.com/a.mp3');
assert.equal(act({ t: 'host:set-media', key: ordinaryQuestion.id, kind: 'image', url: 'javascript:alert(1)' }).response.t, 'error');
assert.equal(act({ t: 'host:set-media', key: ordinaryQuestion.id, kind: 'image', url: '/x' }, a).response.t, 'error');
assert.ok(mediaError('image/svg+xml', 10));
assert.equal(mediaError('audio/mpeg', 10), null);
assert.equal(mediaParts(new Uint8Array(10), 'audio/mpeg', 'bytes=2-4').status, 206);
assert.equal(mediaParts(new Uint8Array(10), 'audio/mpeg', 'bytes=20-').status, 416);
console.log('✓ photo and audio questions');

act({ t: 'host:close' });
room.stage = 'final-themes';
room.finalThemeOrder = [0, 1];
room.finalEliminated = [];
room.finalTurnSlot = 0;
room.teams[0].score = 500;
// The current team removes one theme; the last remaining theme goes to bets.
act({ t: 'team:final-eliminate', index: 1 }, a);
assert.equal(room.stage, 'final-bets');
assert.equal(room.finalThemeIndex, 0);
act({ t: 'team:bet', amount: 200 }, a);
assert.equal(publicRoom(room, screen).teams[0].bet, 0);
assert.equal(publicRoom(room, screen).teams[0].betPlaced, true);
assert.equal(publicRoom(room, screen).final.current.question, null);
act({ t: 'host:final-open' });
act({ t: 'team:answer', text: 'final-secret' }, a);
assert.ok(!JSON.stringify(publicRoom(room, screen)).includes('final-secret'));
assert.equal(publicRoom(room, screen).final.current.answer, null);
act({ t: 'host:final-reveal' });
act({ t: 'host:final-hide' });
assert.equal(room.answerVisible, false);
assert.ok(!JSON.stringify(publicRoom(room, b)).includes('final-secret'));
console.log('✓ final round is separated, hide works');
console.log('\nALL ROLE CHECKS PASSED');
