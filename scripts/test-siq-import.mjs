/** The active deck is the complete SIQ import, with stable per-room shuffling. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DECKS, createRoom, publicRoom } from '../src/shared/engine.mjs';
import MEDIA from '../src/data/media.js';

const deck = DECKS.zoomer;
const boardQuestions = deck.rounds.flatMap((round) => round.categories.flatMap((category) => category.questions));
const allQuestions = [...boardQuestions, ...deck.final.themes];
assert.equal(deck.rounds.length, 3);
assert.deepEqual(deck.rounds.map((round) => round.categories.length), [16, 16, 16]);
assert.equal(boardQuestions.length, 241);
assert.equal(deck.final.themes.length, 17);
assert.equal(allQuestions.length, 258);
assert.equal(new Set(boardQuestions.map((question) => question.id)).size, 241);
assert.equal(allQuestions.filter((question) => question.answer === null).length, 33);

for (const name of ['Мужчины поймут', 'Мужчины не поймут']) {
  const categories = deck.rounds.flatMap((round) => round.categories).filter((category) => category.name === name);
  assert.equal(categories.length, 1, `${name} must remain exact`);
  assert.equal(categories[0].questions.length, 5, `${name} keeps all five source cards`);
}

const mediaUrls = new Set();
for (const entry of Object.values(MEDIA)) {
  for (const key of ['image', 'audio', 'answerImage', 'answerAudio']) {
    if (entry[key]) mediaUrls.add(entry[key]);
  }
  for (const key of ['images', 'audios', 'answerImages', 'answerAudios']) {
    for (const url of entry[key] || []) mediaUrls.add(url);
  }
}
assert.ok(mediaUrls.size >= 170, 'the import retains the referenced SIQ media');
for (const url of mediaUrls) {
  assert.ok(url.startsWith('/media/siq/'), `unexpected media URL: ${url}`);
  assert.ok(existsSync(`public${url}`), `missing media file: ${url}`);
}
assert.ok(Object.values(MEDIA).some((entry) => (entry.images || []).length > 1), 'multiple pictures are retained');
assert.ok(Object.values(MEDIA).some((entry) => (entry.answerImages || []).length > 0), 'answer pictures are retained');

const host = (room) => ({ role: 'host', token: room.hostToken, view: 'admin' });
const first = createRoom('SHUF-A');
const second = createRoom('SHUF-B');
const requiredThemeIds = new Set(deck.rounds.flatMap((round) => round.categories
  .filter((category) => ['Мужчины поймут', 'Мужчины не поймут'].includes(category.name))
  .flatMap((category) => category.questions.map((question) => question.id))));
for (const [questionId, modifierId] of Object.entries(first.modifierAssignments)) {
  const question = boardQuestions.find((item) => item.id === questionId);
  assert.ok(question.answer && question.question && question.sourceKind !== 'modifier', `${modifierId} must not hide a source-empty/instruction/media-only card`);
  assert.ok(!requiredThemeIds.has(questionId), `${modifierId} must not replace a card in a required theme`);
}
const signature = (room) => publicRoom(room, host(room)).board.map((category) => [
  category.id,
  category.questions.map((question) => question.id),
]);
const firstSignature = signature(first);
const secondSignature = signature(second);
assert.notDeepEqual(firstSignature, secondSignature, 'new rooms receive different shuffled orders');
assert.deepEqual(signature(first), firstSignature, 'a room keeps the same order between renders');
const firstIds = firstSignature.flatMap((category) => category[1]);
assert.equal(firstIds.length, 80);
assert.equal(new Set(firstIds).size, 80, 'shuffling does not lose or duplicate board cards');

const hostScreenBoard = publicRoom(first, { ...host(first), view: 'screen' }).board;
const publicScreenBoard = publicRoom(first, { role: 'screen', view: 'screen', token: null }).board;
assert.ok(hostScreenBoard.flatMap((category) => category.questions).some((question) => question.modifier),
  'the host board includes modifier markers');
assert.ok(publicScreenBoard.flatMap((category) => category.questions).every((question) => question.modifier === null),
  'ordinary screens and phones do not receive private modifier presets');

const roundTwo = { ...first, roundIndex: 1 };
const roundTwoBoard = publicRoom(roundTwo, host(roundTwo)).board;
for (const name of ['Мужчины поймут', 'Мужчины не поймут']) {
  const category = roundTwoBoard.find((item) => item.name === name);
  assert.ok(category, `${name} is visible on the shuffled board`);
  assert.equal(category.questions.length, 5);
}

console.log('✓ 258 SIQ questions (241 board + 17 final), 33 source-empty answers preserved');
console.log('✓ exact «Мужчины поймут» / «Мужчины не поймут» themes and all referenced media');
console.log('✓ per-room shuffling is stable and lossless');
console.log('\nALL SIQ IMPORT CHECKS PASSED');
