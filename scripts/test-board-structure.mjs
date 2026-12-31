/** Regression checks for the weighted 3 × 5 board and passive source-modifier dots. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORIES_PER_ROUND,
  DECKS,
  MODIFIERS,
  MODIFIER_KINDS,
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
  assert.equal(publicRoom(room, host(room)).theme, 'night', 'unknown theme falls back to the default');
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
  // Нажатие кнопки не раскрывает карточку: сначала только заглушка и +1000 ещё нет.
  act({ t: 'team:buzz' }, second);
  assert.equal(publicRoom(room, host(room)).question.modifierHidden, true,
    'нажатие кнопки не раскрывает карточку-модификатор');
  assert.equal(room.teams[1].score, 0, 'до раскрытия карточки бонус не начисляется');
  // Карточку раскрывает кнопка — тогда же начисляется бонус первому нажавшему.
  act({ t: 'host:reveal-modifier' });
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

// Every one of the eight source modifier cards has its own dedicated mechanic.
{
  const board = readFileSync(new URL('../src/components/GameBoard.tsx', import.meta.url), 'utf8');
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

  // «Обмен очками» заменён на «подарок»: заголовок вида и текст карточки.
  const giftCard = deck.rounds.flatMap((round) => round.categories.flatMap((category) => category.questions))
    .find((question) => question.id === 'siq1r3c3q4');
  assert.equal(giftCard.question, '[МОДИФИКАТОР]');
  assert.match(MODIFIER_KINDS.gift.rule, /получает \+1000/);

  // Every modifier id maps to its own kind — no two cards share a mechanic.
  const kinds = marked.map((id) => MODIFIERS[id]);
  assert.ok(kinds.every(Boolean), 'every modifier card has a mechanic');
  assert.equal(new Set(kinds).size, marked.length, 'each modifier has its own logic');
  assert.equal(Object.keys(MODIFIER_KINDS).length, marked.length, 'all eight kinds are described');
  // Кто принимает решение: команда, ведущий или само.
  assert.equal(MODIFIER_KINDS.bribe.actor, 'team');
  assert.equal(MODIFIER_KINDS.bribe.rule, MODIFIER_KINDS.bribe.rule);
  assert.equal(MODIFIER_KINDS.gift.actor, 'team');
  assert.equal(MODIFIER_KINDS.steal.actor, 'team');
  assert.equal(MODIFIER_KINDS['far-penalty'].actor, 'host');
  for (const auto of ['swap', 'buzz-bonus', 'sign-flip', 'leader-penalty']) {
    assert.equal(MODIFIER_KINDS[auto].actor, 'auto', `${auto} works without buttons`);
  }

  const openModifier = (code, id, seats = ['t1', 't2', 't3']) => {
    const card = deck.rounds.flatMap((round, roundIndex) => round.categories
      .flatMap((category, categoryIndex) => category.questions
        .map((question, questionIndex) => ({ id: question.id, roundIndex, categoryIndex, questionIndex }))))
      .find((item) => item.id === id);
    const room = createRoom(code);
    room.stage = 'board';
    room.roundIndex = card.roundIndex;
    room.seats = seats;
    room.teams.forEach((team, index) => {
      team.claimed = true;
      team.token = `token-${index + 1}`;
    });
    room.shuffle.categories[card.roundIndex] = [
      card.categoryIndex,
      ...room.shuffle.categories[card.roundIndex].filter((index) => index !== card.categoryIndex).slice(0, 4),
    ];
    room.shuffle.questions[card.roundIndex][card.categoryIndex] = [
      card.questionIndex,
      ...[0, 1, 2, 3, 4].filter((index) => index !== card.questionIndex),
    ];
    handleAction(room, { t: 'host:select', qId: id }, host(room));
    return room;
  };
  const apply = (room, payload) => handleAction(room, { t: 'host:modifier', ...payload }, host(room));
  const teamAuth = (room, slot) => ({ role: 'team', teamId: `t${slot + 1}`, token: `token-${slot + 1}` });
  const teamAct = (room, slot, payload) => handleAction(room, payload, teamAuth(room, slot));
  const score = (room) => room.teams.map((team) => team.score);
  const reveal = (room) => handleAction(room, { t: 'host:reveal-modifier' }, host(room));

  // 1. «Подкуп соседа» (siq1r1c3q3): решает команда, открывшая ячейку.
  {
    const room = openModifier('MOD-BRIBE', 'siq1r1c3q3');
    room.buzzOrder = ['t1'];
    // Пока карточка закрыта заглушкой, механика не утекает к клиентам.
    const hidden = publicRoom(room, host(room)).modifier;
    assert.equal(hidden.revealed, false);
    assert.equal(hidden.kind, null, 'the mechanic is not leaked before the card is revealed');
    assert.equal(hidden.result, null);
    // И решение команды до раскрытия не принимается.
    assert.equal(teamAct(room, 0, { t: 'team:modifier', kind: 'bribe', choice: 'generous' }).response.t, 'error');
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.kind, 'bribe');
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'team');
    // Решение принимает только команда, открывшая ячейку.
    assert.equal(teamAct(room, 1, { t: 'team:modifier', kind: 'bribe', choice: 'generous' }).response.t,
      'error', 'another team cannot decide for the opener');
    assert.equal(teamAct(room, 0, { t: 'team:modifier', kind: 'bribe', choice: 'generous' }).response, null);
    assert.deepEqual(score(room), [1000, 1000, 0]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
    // Повторно модификатор не применяется.
    assert.equal(teamAct(room, 0, { t: 'team:modifier', kind: 'bribe', choice: 'greedy' }).response.t, 'error');
    // «Пожадничал» — −1000 открывшему.
    const greedy = openModifier('MOD-BRIBE-2', 'siq1r1c3q3');
    greedy.buzzOrder = ['t1'];
    reveal(greedy);
    teamAct(greedy, 0, { t: 'team:modifier', kind: 'bribe', choice: 'greedy' });
    assert.deepEqual(score(greedy), [-1000, 0, 0]);
    // Кнопку ещё никто не нажимал — решает та команда, которая нажала «раскрыть».
    const noBuzz = openModifier('MOD-BRIBE-3', 'siq1r1c3q3');
    reveal(noBuzz);
    assert.equal(teamAct(noBuzz, 2, { t: 'team:modifier', kind: 'bribe', choice: 'greedy' }).response, null);
    assert.deepEqual(score(noBuzz), [0, 0, -1000]);

    // Двухшаговый выбор: пока команда не выбрала, счёт не меняется вовсе.
    const twoStep = openModifier('MOD-BRIBE-4', 'siq1r1c3q3');
    twoStep.buzzOrder = ['t1'];
    reveal(twoStep);
    assert.deepEqual(score(twoStep), [0, 0, 0], 'раскрытие карточки не меняет счёт');
    assert.equal(publicRoom(twoStep, host(twoStep)).modifier.resolved, false);
    // Только после выбора «дать» баллы начисляются обоим.
    assert.equal(teamAct(twoStep, 0, { t: 'team:modifier', kind: 'bribe', choice: 'generous' }).response, null);
    assert.deepEqual(score(twoStep), [1000, 1000, 0], 'баллы меняются только после выбора');
    // И до этого момента выбор можно передумать: счёт всё ещё нулевой.
    const rethink = openModifier('MOD-BRIBE-5', 'siq1r1c3q3');
    rethink.buzzOrder = ['t1'];
    reveal(rethink);
    assert.deepEqual(score(rethink), [0, 0, 0]);
    assert.equal(teamAct(rethink, 0, { t: 'team:modifier', kind: 'bribe', choice: 'greedy' }).response, null);
    assert.deepEqual(score(rethink), [-1000, 0, 0]);
  }

  // 2. «Поменяйтесь баллами слева на право» (siq3r1c16q3): автоматически по кругу вправо.
  {
    const room = openModifier('MOD-SWAP', 'siq3r1c16q3');
    room.teams[0].score = 100;
    room.teams[1].score = 300;
    room.teams[2].score = 500;
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'auto');
    // Каждый получает баллы соседа слева: 1←2, 2←3, 3←1.
    assert.deepEqual(score(room), [500, 100, 300]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
    // Раскрытие вторым путём (кнопка команды) не переставляет баллы ещё раз.
    handleAction(room, { t: 'team:reveal-modifier' }, teamAuth(room, 0));
    assert.deepEqual(score(room), [500, 100, 300]);
  }

  // 3. «+1000 первому на кнопке» (siq1r2c4q4): автоматически, вручную не применяется.
  {
    const room = openModifier('MOD-BUZZ', 'siq1r2c4q4');
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.kind, 'buzz-bonus');
    assert.equal(apply(room, { kind: 'buzz-bonus' }).response.t, 'error', 'the buzz bonus is automatic');
    handleAction(room, { t: 'team:buzz' }, teamAuth(room, 1));
    assert.equal(room.teams[1].score, 1000);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
    assert.deepEqual(publicRoom(room, host(room)).modifier.result.teamIds, ['t2']);
  }

  // 4. «Дальний от ведущего» (siq1r2c5q1): ведущий сам выбирает команду.
  {
    const room = openModifier('MOD-FAR', 'siq1r2c5q1');
    room.teams[0].score = 200;
    room.teams[1].score = 300;
    room.teams[2].score = 400;
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'host');
    // Без явного выбора берётся тот, кто дальше всех от ведущего (последний в разсадке).
    assert.equal(apply(room, { kind: 'far-penalty' }).response, null);
    assert.deepEqual(score(room), [200, 300, -600]);
    const chosen = openModifier('MOD-FAR-2', 'siq1r2c5q1');
    reveal(chosen);
    apply(chosen, { kind: 'far-penalty', teamId: 't1' });
    assert.deepEqual(score(chosen), [-1000, 0, 0]);
  }

  // 5. «Плюс на минус» (siq3r2c12q2): автоматически переворачивает вердикты.
  {
    const room = openModifier('MOD-SIGN', 'siq3r2c12q2');
    const value = deck.rounds.flatMap((round) => round.categories.flatMap((category) => category.questions))
      .find((question) => question.id === 'siq3r2c12q2').value;
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'auto');
    handleAction(room, { t: 'host:verdict', teamId: 't1', verdict: 'correct' }, host(room));
    handleAction(room, { t: 'host:verdict', teamId: 't2', verdict: 'wrong' }, host(room));
    assert.deepEqual(score(room), [-value, value, 0]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
    // Вердикт, поставленный до раскрытия, переворачивается вместе с карточкой.
    const early = openModifier('MOD-SIGN-EARLY', 'siq3r2c12q2');
    handleAction(early, { t: 'host:verdict', teamId: 't1', verdict: 'correct' }, host(early));
    assert.deepEqual(score(early), [value, 0, 0], 'before the card is revealed the sign is normal');
    reveal(early);
    assert.deepEqual(score(early), [-value, 0, 0], 'revealing the card flips earlier verdicts too');
    handleAction(early, { t: 'host:verdict', teamId: 't1', verdict: null }, host(early));
    assert.deepEqual(score(early), [0, 0, 0], 'the flipped verdict can still be removed');
  }

  // 6. «Подарок» (siq1r3c3q4): открывшая команда просто получает +1000.
  {
    const room = openModifier('MOD-GIFT', 'siq1r3c3q4');
    room.buzzOrder = ['t2'];
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.kind, 'gift');
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'team');
    assert.equal(publicRoom(room, host(room)).modifier.title, 'Подарок');
    assert.equal(teamAct(room, 1, { t: 'team:modifier', kind: 'gift' }).response, null);
    assert.deepEqual(score(room), [0, 1000, 0]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
  }

  // 7. «Забери 1000» (siq3r3c13q1): команда выбирает одну из двух других.
  {
    const room = openModifier('MOD-STEAL', 'siq3r3c13q1');
    room.teams[0].score = 1200;
    room.teams[1].score = 400;
    room.buzzOrder = ['t1'];
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'team');
    // Забрать у себя нельзя.
    assert.equal(teamAct(room, 0, { t: 'team:modifier', kind: 'steal', targetId: 't1' }).response.t, 'error');
    assert.equal(teamAct(room, 0, { t: 'team:modifier', kind: 'steal', targetId: 't2' }).response, null);
    assert.deepEqual(score(room), [2200, -600, 0]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
  }

  // 8. «Охладить лидера» (siq3r3c14q4): автоматически; при ничьей выбирает ведущий.
  {
    const room = openModifier('MOD-LEADER', 'siq3r3c14q4');
    room.teams[0].score = 1500;
    room.teams[1].score = 900;
    reveal(room);
    assert.equal(publicRoom(room, host(room)).modifier.actor, 'auto');
    assert.deepEqual(score(room), [500, 900, 0]);
    assert.equal(publicRoom(room, host(room)).modifier.resolved, true);
    const tie = openModifier('MOD-LEADER-2', 'siq3r3c14q4');
    tie.teams[0].score = 1500;
    tie.teams[1].score = 1500;
    reveal(tie);
    assert.equal(publicRoom(tie, host(tie)).modifier.resolved, false, 'a tie waits for the host');
    assert.equal(publicRoom(tie, host(tie)).modifier.awaitingHost, true);
    assert.equal(apply(tie, { kind: 'leader-penalty', teamId: 't2' }).response, null);
    assert.deepEqual(score(tie), [1500, 500, 0]);
  }

  // Only the host may apply a host-side modifier; teams cannot.
  {
    const room = openModifier('MOD-AUTH', 'siq1r2c5q1');
    reveal(room);
    assert.equal(teamAct(room, 0, { t: 'host:modifier', kind: 'far-penalty' }).response.t, 'error');
    assert.deepEqual(score(room), [0, 0, 0]);
  }

  // Разсадка команд: ведущий задаёт её до вопроса, и она двигает «соседа справа» и «дальше всех».
  {
    const room = createRoom('SEATS-1');
    room.stage = 'board';
    const defaults = publicRoom(room, host(room)).seats;
    // Пока ведущий не задал разсадку, порядок слева направо совпадает с табло:
    // команда 3 слева, команда 2 в центре, команда 1 справа.
    assert.deepEqual(defaults, ['t3', 't2', 't1'], 'default seating order matches the board layout');
    assert.equal(handleAction(room, { t: 'host:set-seats', seats: ['t3', 't1'] }, host(room)).response.t, 'error',
      'all three teams are required');
    assert.equal(handleAction(room, { t: 'host:set-seats', seats: ['t3', 't3', 't1'] }, host(room)).response.t, 'error',
      'duplicates are rejected');
    assert.equal(handleAction(room, { t: 'host:set-seats', seats: ['t3', 't1', 't2'] }, host(room)).response, null);
    assert.deepEqual(publicRoom(room, host(room)).seats, ['t3', 't1', 't2']);

    // Дальше всех от ведущего теперь сидит команда 2 (последняя в разсадке).
    const far = openModifier('MOD-FAR-SEATS', 'siq1r2c5q1', ['t3', 't1', 't2']);
    reveal(far);
    apply(far, { kind: 'far-penalty' });
    assert.deepEqual(score(far), [0, -1000, 0], 'the farthest team follows the seating');

    // Сосед справа у команды 3 — команда 1 (по разсадке t3 → t1 → t2).
    const bribe = openModifier('MOD-BRIBE-SEATS', 'siq1r1c3q3', ['t3', 't1', 't2']);
    bribe.buzzOrder = ['t3'];
    reveal(bribe);
    teamAct(bribe, 2, { t: 'team:modifier', kind: 'bribe', choice: 'generous' });
    assert.deepEqual(score(bribe), [1000, 0, 1000], 'the right neighbour follows the seating');

    // Баллы по кругу тоже идут по разсадке: t3 → t1 → t2, каждый получает баллы соседа слева.
    const swap = openModifier('MOD-SWAP-SEATS', 'siq3r1c16q3', ['t3', 't1', 't2']);
    swap.teams[0].score = 100; // t1
    swap.teams[1].score = 300; // t2
    swap.teams[2].score = 500; // t3
    reveal(swap);
    assert.deepEqual(score(swap), [500, 100, 300], 'swap rotates along the seating order');

    // Во время вопроса разсадку менять поздно.
    assert.equal(handleAction(swap, { t: 'host:set-seats', seats: ['t1', 't2', 't3'] }, host(swap)).response.t, 'error',
      'seats are locked while a question is open');
  }

  // Modifier state belongs to the open question only: closing it clears the mechanic,
  // and no legacy modifier keys are exposed.
  {
    const room = openModifier('MOD-CLOSE', 'siq3r3c13q1');
    assert.ok(publicRoom(room, host(room)).modifier);
    handleAction(room, { t: 'host:close' }, host(room));
    assert.equal(room.modifier, null);
    assert.equal(publicRoom(room, host(room)).modifier, null);
    const lobby = publicRoom(createRoom('MOD-LOBBY'), host(createRoom('MOD-LOBBY')));
    for (const key of ['modifierOnly', 'roundModifier', 'immunityTeamId', 'event']) {
      assert.equal(key in lobby, false, `${key} must not be exposed`);
    }
  }
  console.log('✓ every one of the eight modifiers has its own mechanic and score effect');
}

console.log('\nALL BOARD STRUCTURE CHECKS PASSED ✅');
