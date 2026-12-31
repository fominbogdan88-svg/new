/** Regression checks for the weighted 3 × 5 board and passive source-modifier dots. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORIES_PER_ROUND,
  DECKS,
  activeQuestions,
  createRoom,
  handleAction,
  publicRoom,
} from '../src/shared/engine.mjs';

const deck = DECKS.zoomer;
const host = (room) => ({ role: 'host', token: room.hostToken, view: 'admin' });
const atRound = (room, roundIndex) => ({ ...room, roundIndex });

// Every room has five distinct themes per round, and no modifier state exists.
for (let index = 0; index < 250; index += 1) {
  const room = createRoom(`BOARD-${index}`);
  for (let roundIndex = 0; roundIndex < 3; roundIndex += 1) {
    const view = publicRoom(atRound(room, roundIndex), host(room));
    assert.equal(view.board.length, CATEGORIES_PER_ROUND);
    assert.equal(new Set(view.board.map((category) => category.id)).size, CATEGORIES_PER_ROUND);
    const questions = view.board.flatMap((category) => category.questions);
    assert.equal(questions.length, activeQuestions(room, deck, roundIndex).length);
    assert.ok(questions.every((question) => Object.keys(question).sort().join(',') === 'id,sourceModifier,value'));
    assert.ok(questions.every((question) => typeof question.sourceModifier === 'boolean'));
    // Цены на табло всегда идут лесенкой: каждая тема — строго по возрастанию номинала.
    const ladders = [[100, 200, 300, 400, 500], [200, 400, 600, 800, 1000], [300, 600, 900, 1200, 1500]];
    for (const category of view.board) {
      assert.deepEqual(category.questions.map((question) => question.value), ladders[roundIndex],
        `round ${roundIndex + 1} theme ${category.name}: prices go up like a Svoya Igra ladder`);
    }
    // Все строки табло стоят в одних и тех же колонках: лесенка одна для всего раунда.
    const columns = view.board.map((category) => category.questions.map((question) => question.value).join(','));
    assert.equal(new Set(columns).size, 1, 'every theme shares the same price columns');
  }
}
console.log('✓ 250 rooms: five themes per round, ascending price ladders in aligned columns');

// A source-theme in the reserve must not be openable from a stale client.
{
  const room = createRoom('RESERVE');
  room.stage = 'board';
  const playableIds = new Set(activeQuestions(room, deck, 0).map((question) => question.id));
  const reserved = deck.rounds[0].categories.flatMap((category) => category.questions)
    .find((question) => !playableIds.has(question.id));
  assert.ok(reserved, 'the source bank has a reserve question');
  handleAction(room, { t: 'host:select', qId: reserved.id }, host(room));
  assert.equal(room.currentId, null, 'reserve questions cannot be opened');
  assert.equal(room.stage, 'board');
  console.log('✓ reserve questions cannot be opened from a stale board');
}

// Source instruction cards open with their original text like any other card.
{
  const room = createRoom('SOURCE-CARD');
  room.stage = 'board';
  room.shuffle.categories[0] = [2, 0, 1, 3, 4];
  const card = publicRoom(room, host(room)).board.flatMap((category) => category.questions)[0];
  handleAction(room, { t: 'host:select', qId: card.id }, host(room));
  const opened = publicRoom(room, host(room));
  const original = deck.rounds[0].categories.flatMap((category) => category.questions)
    .find((question) => question.id === card.id);
  assert.equal(opened.question.question, original.question);
  assert.equal(opened.question.answer, original.answer);
  console.log('✓ source cards open normally with their original text');
}

// Corner button: the host switches which .siq archive the round's themes come from.
{
  const room = createRoom('ARCHIVE-1');
  const act = (msg, auth = host(room)) => handleAction(room, msg, auth);
  act({ t: 'host:start' });
  assert.equal(publicRoom(room, host(room)).archiveMode, 'mix');
  assert.equal(publicRoom(room, host(room)).archives.length, 4, 'mix + three SIQ archives');
  // Выбираем архив 2: почти все темы раунда — из него.
  act({ t: 'host:set-archive', archive: 2 });
  const archiveBoard = publicRoom(room, host(room)).board;
  assert.equal(publicRoom(room, host(room)).archiveMode, 2);
  assert.ok(archiveBoard.filter((category) => category.archive === 2).length >= 4,
    'the chosen archive supplies the round themes');
  // Каждая тема по-прежнему лесенка номиналов, тем ровно пять.
  assert.equal(archiveBoard.length, CATEGORIES_PER_ROUND);
  assert.equal(new Set(archiveBoard.map((category) => category.id)).size, CATEGORIES_PER_ROUND);
  // Возврат к миксу снова даёт темы из разных архивов.
  act({ t: 'host:set-archive', archive: 'mix' });
  assert.equal(publicRoom(room, host(room)).archiveMode, 'mix');
  // Как только в раунде сыгран вопрос, архив зафиксирован до следующего раунда.
  act({ t: 'host:select', qId: publicRoom(room, host(room)).board[0].questions[0].id });
  act({ t: 'host:close' });
  const refused = act({ t: 'host:set-archive', archive: 1 });
  assert.equal(refused.response?.t, 'error', 'archive is locked once the round has started');
  assert.equal(publicRoom(room, host(room)).archiveMode, 'mix');
  // Следующий раунд снова можно собрать из выбранного архива.
  act({ t: 'host:next-round' });
  act({ t: 'host:set-archive', archive: 3 });
  const round2 = publicRoom(room, host(room));
  assert.equal(round2.roundIndex, 1);
  assert.ok(round2.board.filter((category) => category.archive === 3).length >= 4,
    'the next round takes themes from the chosen archive');
  // Во время вопроса смена архива не проходит.
  act({ t: 'host:select', qId: round2.board[0].questions[0].id });
  act({ t: 'host:set-archive', archive: 1 });
  assert.equal(publicRoom(room, host(room)).archiveMode, 3, 'no archive change while a question is open');
  act({ t: 'host:close' });
  console.log('✓ corner button switches the theme archive and locks after the round starts');
}

// Corner button: switching the visual theme never touches scores or progress.
{
  const room = createRoom('THEME-1');
  const act = (msg, auth = host(room)) => handleAction(room, msg, auth);
  act({ t: 'host:start' });
  room.teams[0].score = 700;
  room.teams[0].claimed = true;
  room.shuffle.categories[0] = [2, 0, 1, 3, 4];
  const question = publicRoom(room, host(room)).board[0].questions[0].id;
  act({ t: 'host:select', qId: question });
  act({ t: 'host:close' });
  const before = publicRoom(room, host(room));
  const beforeBoard = before.board.map((category) => category.id);
  for (const theme of ['forest', 'night', 'tree']) {
    act({ t: 'host:set-theme', theme });
    const view = publicRoom(room, host(room));
    assert.equal(view.theme, theme, `theme switches to ${theme}`);
    assert.equal(view.themes.length, 3, 'three visual themes are offered');
    assert.equal(room.teams[0].score, 700, 'scores survive a theme switch');
    assert.deepEqual(room.answered, [question], 'answered questions survive a theme switch');
    assert.deepEqual(view.board.map((category) => category.id), beforeBoard, 'the board is unchanged');
  }
  assert.equal(act({ t: 'host:set-theme', theme: 'unknown' }).response, null);
  assert.equal(publicRoom(room, host(room)).theme, 'tree', 'unknown theme falls back to the default');
  const teamAuth = { role: 'team', teamId: 't1', token: room.teams[0].token || 'nope' };
  assert.equal(act({ t: 'host:set-theme', theme: 'night' }, teamAuth).response.t, 'error',
    'only the host may change the theme');
  console.log('✓ theme switch keeps scores, answered questions and the board intact');
}

// The «ЛОПАЕМ ШАРЫ» card is now +1000 to the first team that buzzes.
{
  const room = createRoom('BUZZ-BONUS');
  const act = (msg, auth = host(room)) => handleAction(room, msg, auth);
  const join = (slot) => {
    const joined = act({ t: 'join', slot, name: `T${slot}`, password: room.joinPassword }, null).response;
    return { role: 'team', teamId: joined.teamId, token: joined.token };
  };
  const first = join(0);
  const second = join(1);
  act({ t: 'host:start' });
  room.roundIndex = 1;
  room.shuffle.categories[1] = [3, 0, 1, 2, 4];
  room.shuffle.questions[1][3] = [0, 1, 2, 3, 4];
  room.stage = 'board';
  act({ t: 'host:select', qId: 'siq1r2c4q4' });
  // Карточка-модификатор сначала закрыта: сначала только заглушка.
  const hidden = publicRoom(room, host(room)).question;
  assert.equal(hidden.modifierHidden, true);
  assert.match(hidden.question, /модификатор/i);
  assert.equal(publicRoom(room, host(room)).modifierRevealed, false);
  // Первое нажатие кнопки раскрывает модификатор (и даёт бонус +1000).
  act({ t: 'team:buzz' }, second);
  assert.equal(publicRoom(room, host(room)).question.question, '+1000 баллов команде, которая открыла вопрос');
  assert.equal(publicRoom(room, host(room)).question.modifierHidden, false);
  assert.equal(room.teams[1].score, 1000, 'first buzzer receives the automatic +1000');
  assert.equal(room.teams[0].score, 0);
  const view = publicRoom(room, first);
  assert.equal(view.buzzBonus.teamId, second.teamId);
  assert.equal(view.buzzBonus.amount, 1000);
  act({ t: 'team:buzz' }, first);
  assert.equal(room.teams[1].score, 1000, 'later buzzers do not receive the bonus again');
  assert.equal(room.teams[0].score, 0);
  act({ t: 'host:verdict', teamId: second.teamId, verdict: 'correct' });
  assert.equal(room.teams[1].score, 1800, 'normal verdict stacks on top of the bonus');
  act({ t: 'host:close' });
  assert.equal(publicRoom(room, host(room)).buzzBonus.teamId, null, 'bonus state closes with the question');
  assert.equal(room.teams[1].score, 1800, 'closing keeps the awarded bonus');
  console.log('✓ «ЛОПАЕМ ШАРЫ» awards +1000 to the first buzzer');
}

// Source modifier cards are passive dots only: no automatic modifier state exists.
{
  const engine = readFileSync(new URL('../src/shared/engine.mjs', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../src/components/GameBoard.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(engine, /immunity|auction|MODIFIER_MAP|modifierOnly|roundModifier/i);
  assert.match(board, /data-source-modifier/);
  const marked = deck.rounds.flatMap((round) => round.categories.flatMap((category) =>
    category.questions.filter((question) => question.sourceModifier).map((question) => question.id)));
  assert.deepEqual(marked, [
    'siq1r1c3q3',
    'siq3r1c16q3',
    'siq1r2c4q4',
    'siq1r2c5q1',
    'siq3r2c12q2',
    'siq1r3c3q4',
    'siq3r3c13q1',
    'siq3r3c14q4',
  ]);
  assert.equal(deck.final.themes.some((theme) => theme.sourceModifier), false);
  const bonusCard = deck.rounds[1].categories[3].questions.find((question) => question.id === 'siq1r2c4q4');
  assert.equal(bonusCard.question, '+1000 баллов команде, которая открыла вопрос');
  assert.equal(bonusCard.buzzBonus, 1000);
  const view = publicRoom(createRoom('CLEAN'), host(createRoom('CLEAN')));
  for (const key of ['modifier', 'modifierOnly', 'roundModifier', 'immunityTeamId', 'event']) {
    assert.equal(key in view, false, `${key} must not be exposed`);
  }
  console.log('✓ exactly eight source cards carry a passive dot; no automatic modifier state exists');
}

console.log('\nALL BOARD STRUCTURE CHECKS PASSED ✅');
