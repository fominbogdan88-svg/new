/** The complete SIQ bank is preserved; each room plays a weighted 3 × 5 board. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  ARCHIVE_WEIGHTS,
  CATEGORIES_PER_ROUND,
  DECKS,
  activeQuestions,
  createRoom,
  publicRoom,
} from '../src/shared/engine.mjs';
import MEDIA from '../src/data/media.js';

const deck = DECKS.zoomer;
// These are source-bank counts, not the number of categories on one board.
const sourceCategories = deck.rounds.flatMap((round) => round.categories);
const boardQuestions = deck.rounds.flatMap((round) => round.categories.flatMap((category) => category.questions));
const allQuestions = [...boardQuestions, ...deck.final.themes];
assert.equal(deck.rounds.length, 3);
assert.deepEqual(deck.rounds.map((round) => round.categories.length), [16, 16, 16]);
assert.equal(boardQuestions.length, 241);
assert.equal(deck.final.themes.length, 17);
assert.equal(allQuestions.length, 258);
assert.equal(new Set(boardQuestions.map((question) => question.id)).size, 241);
assert.equal(allQuestions.filter((question) => question.answer === null).length, 33);
assert.equal(CATEGORIES_PER_ROUND, 5);
assert.deepEqual(ARCHIVE_WEIGHTS, [0.5, 0.25, 0.25]);

for (const name of ['Мужчины поймут', 'Мужчины не поймут']) {
  const categories = sourceCategories.filter((category) => category.name === name);
  assert.equal(categories.length, 1, `${name} must remain exact`);
  assert.equal(categories[0].questions.length, 5, `${name} keeps all five source cards`);
  assert.equal(categories[0].archive, 1, 'the required themes stay in the Dora archive');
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

const host = (room, view = 'admin') => ({ role: 'host', token: room.hostToken, view });
const atRound = (room, roundIndex) => ({ ...room, roundIndex });
const signature = (room) => deck.rounds.map((_, roundIndex) =>
  publicRoom(atRound(room, roundIndex), host(room)).board.map((category) => [
    category.id,
    category.archive,
    category.questions.map((question) => question.id),
  ]));

const first = createRoom('SHUF-A');
const second = createRoom('SHUF-B');
assert.deepEqual(first.modifierAssignments, {}, 'automatic modifiers are disabled');
assert.deepEqual(second.modifierAssignments, {}, 'automatic modifiers are disabled');

const firstSignature = signature(first);
const secondSignature = signature(second);
assert.notDeepEqual(firstSignature, secondSignature, 'new rooms receive different shuffled boards');
assert.deepEqual(signature(first), firstSignature, 'a room keeps the same board between renders');

for (const room of [first, second]) {
  for (let roundIndex = 0; roundIndex < deck.rounds.length; roundIndex += 1) {
    const view = publicRoom(atRound(room, roundIndex), host(room));
    assert.equal(view.board.length, CATEGORIES_PER_ROUND, `round ${roundIndex + 1} has five themes`);
    assert.equal(new Set(view.board.map((category) => category.id)).size, CATEGORIES_PER_ROUND);
    const ids = view.board.flatMap((category) => category.questions.map((question) => question.id));
    assert.equal(ids.length, activeQuestions(room, deck, roundIndex).length);
    assert.equal(new Set(ids).size, ids.length, 'shuffling does not lose or duplicate board cards');
    for (const category of view.board) {
      const source = deck.rounds[roundIndex].categories[Number(category.id.split('c')[1])];
      assert.equal(category.name, source.name, 'theme membership/name is unchanged');
      assert.equal(category.archive, source.archive, 'source archive is retained');
      assert.equal(category.questions.length, source.questions.length, 'all source cards in a selected theme are retained');
    }
    const questions = view.board.flatMap((category) => category.questions);
    assert.ok(questions.every((question) => question.modifier === null), 'no automatic modifier markers');
    const sourceMarkers = questions.filter((question) => question.sourceModifier).map((question) => question.id);
    const expectedSourceMarkers = activeQuestions(room, deck, roundIndex)
      .filter((question) => question.sourceKind === 'modifier').map((question) => question.id);
    assert.deepEqual(new Set(sourceMarkers), new Set(expectedSourceMarkers), 'only source cards get the neutral marker');

    const hostScreen = publicRoom(atRound(room, roundIndex), host(room, 'screen'));
    const ordinaryScreen = publicRoom(atRound(room, roundIndex), { role: 'screen', view: 'screen', token: null });
    assert.deepEqual(
      hostScreen.board.flatMap((category) => category.questions).map((question) => question.sourceModifier),
      ordinaryScreen.board.flatMap((category) => category.questions).map((question) => question.sourceModifier),
      'the common screen receives the same source-card markers as the host',
    );
  }
}

// The host media list still contains every source occurrence, including themes
// not drawn for this particular room. Nothing is silently deleted from the bank.
const mediaList = publicRoom(first, host(first)).mediaList;
assert.equal(mediaList.length, 258);
assert.deepEqual(new Set(mediaList.filter((item) => !item.key.startsWith('final-')).map((item) => item.key)),
  new Set(boardQuestions.map((question) => question.id)));

// A broad statistical check catches accidental modulo/weight bugs without
// making the test depend on an exact random sequence.
const archiveCounts = [0, 0, 0, 0];
for (let index = 0; index < 400; index += 1) {
  const room = createRoom(`WEIGHT-${index}`);
  for (const [roundIndex, order] of room.shuffle.categories.entries()) {
    for (const categoryIndex of order) {
      archiveCounts[deck.rounds[roundIndex].categories[categoryIndex].archive] += 1;
    }
  }
}
const totalDraws = archiveCounts.slice(1).reduce((sum, count) => sum + count, 0);
assert.equal(totalDraws, 400 * 3 * 5);
assert.ok(archiveCounts[1] / totalDraws > 0.43 && archiveCounts[1] / totalDraws < 0.57, 'Dora archive is approximately 50%');
assert.ok(archiveCounts[2] / totalDraws > 0.18 && archiveCounts[2] / totalDraws < 0.32, 'second archive is approximately 25%');
assert.ok(archiveCounts[3] / totalDraws > 0.18 && archiveCounts[3] / totalDraws < 0.32, 'third archive is approximately 25%');

console.log('✓ complete 258-question SIQ source bank and all referenced media preserved');
console.log('✓ each room has 3 rounds × 5 distinct themes, with intact source themes');
console.log('✓ independent archive draw is approximately 50% / 25% / 25%');
console.log('✓ automatic modifiers are disabled; source cards keep neutral marker data');
console.log('\nALL SIQ IMPORT CHECKS PASSED');
