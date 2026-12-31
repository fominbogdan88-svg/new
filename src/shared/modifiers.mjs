/**
 * Отдельная механика для каждого модификатора из SIQ-архивов.
 *
 * Модификатор — не просто текст на карточке: у него своё состояние в комнате
 * (`room.modifier`), своё действие ведущего (`host:modifier`) и своё изменение
 * очков. Движок вызывает `createModifierState` при открытии карточки и
 * `applyModifierAction` по команде `host:modifier`; здесь же лежит описание
 * каждого вида для интерфейса и `modifierView` для общего состояния комнаты.
 */
import { isTeamWithResult, totalScore } from './results.mjs';

/** Сумма, которой оперируют модификаторы («халявные 1000 баллов» и т. п.). */
export const MODIFIER_AMOUNT = 1000;

/**
 * Восемь карточек-модификаторов из трёх SIQ-архивов и вид механики у каждой.
 * Порядок совпадает с порядком карточек в `zoomer.js`.
 */
export const MODIFIERS = Object.freeze({
  siq1r1c3q3: 'bribe',
  siq3r1c16q3: 'swap',
  siq1r2c4q4: 'buzz-bonus',
  siq1r2c5q1: 'far-penalty',
  siq3r2c12q2: 'sign-flip',
  siq1r3c3q4: 'exchange',
  siq3r3c13q1: 'steal',
  siq3r3c14q4: 'leader-penalty',
});

export const MODIFIER_QUESTION_IDS = Object.freeze(Object.keys(MODIFIERS));

/** Описание вида механики: заголовок и правило для пульта ведущего. */
export const MODIFIER_KINDS = Object.freeze({
  bribe: {
    title: 'Подкуп соседа',
    rule: 'Открывший ячейку решает: дать ли игроку справа 1000 баллов. Поделился — +1000 обоим, пожадничал — −1000 открывшему.',
  },
  swap: {
    title: 'Поменяйтесь баллами',
    rule: 'Соседи слева и справа меняются накопленными баллами.',
  },
  'buzz-bonus': {
    title: '+1000 первому на кнопке',
    rule: 'Первая команда, нажавшая кнопку, получает +1000.',
  },
  'far-penalty': {
    title: 'Дальний от ведущего',
    rule: 'Команда, которая сидит дальше всех от ведущего, теряет 1000 баллов.',
  },
  'sign-flip': {
    title: 'Плюс на минус',
    rule: 'На этом вопросе верный ответ приносит минус, а неверный — плюс.',
  },
  exchange: {
    title: 'Обмен очками',
    rule: 'Обменяйся очками с игроком, который передал тебе вопрос.',
  },
  steal: {
    title: 'Забери 1000',
    rule: 'Открывший забирает 1000 баллов у любой команды.',
  },
  'leader-penalty': {
    title: 'Охладить лидера',
    rule: 'Команда-лидер теряет 1000 баллов.',
  },
});

export function modifierKindFor(questionId) {
  return MODIFIERS[questionId] || null;
}

/** Начальное состояние модификатора, когда его карточка открыта. */
export function createModifierState(questionId) {
  const kind = modifierKindFor(questionId);
  if (!kind) return null;
  return { questionId, kind, resolved: false, result: null };
}

/** Состояние модификатора для клиентов (пульт, экран, телефон). */
export function modifierView(state, admin = false) {
  if (!state) return null;
  const info = MODIFIER_KINDS[state.kind] || { title: state.kind, rule: '' };
  return {
    questionId: state.questionId,
    kind: state.kind,
    title: info.title,
    rule: info.rule,
    resolved: Boolean(state.resolved),
    result: state.result
      ? { text: state.result.text, teamIds: [...(state.result.teamIds || [])] }
      : null,
    canApply: Boolean(admin),
  };
}

const teamById = (room, id) => room.teams.find((team) => team.id === id) || null;
const teamLabel = (team) => `${team.emoji || ''} ${team.name}`.trim();
const firstBuzzer = (room) => teamById(room, room.buzzOrder?.[0]);

/** «Сосед справа» — следующий слот по кругу (t1 → t2 → t3 → t1). */
function nextSlotTeam(room, team) {
  const ordered = [...room.teams].sort((a, b) => a.slot - b.slot);
  const index = ordered.findIndex((item) => item.id === team.id);
  if (index === -1) return null;
  return ordered[(index + 1) % ordered.length] || null;
}

/** «Дальше всех от ведущего» — команда с самым дальним слотом. */
function farthestTeam(room) {
  return [...room.teams].sort((a, b) => b.slot - a.slot)[0] || null;
}

function addScore(team, delta) {
  team.score += delta;
  team.manuallyScored = true;
}

function swapScores(left, right) {
  const score = left.score;
  left.score = right.score;
  right.score = score;
  left.manuallyScored = true;
  right.manuallyScored = true;
}

/** Команды, которые уже в игре и делят первое место. */
function leadersOf(room) {
  const participants = room.teams.filter(isTeamWithResult);
  if (!participants.length) return [];
  const top = Math.max(...participants.map(totalScore));
  return participants.filter((team) => totalScore(team) === top);
}

function finish(state, text, teamIds = []) {
  state.resolved = true;
  state.result = { text, teamIds };
  return { text, teamId: teamIds[0] || null, teamIds };
}

const HANDLERS = {
  /** «Если ты открыл эту ячейку, ты решаешь получит ли игрок справа халявные 1000». */
  bribe(room, state, msg) {
    const opener = teamById(room, msg.teamId) || firstBuzzer(room);
    if (!opener) return { error: 'Выберите команду, которая открыла ячейку' };
    const neighbor = nextSlotTeam(room, opener);
    if (msg.choice === 'generous') {
      if (!neighbor) return { error: 'Нет соседа справа' };
      addScore(neighbor, MODIFIER_AMOUNT);
      addScore(opener, MODIFIER_AMOUNT);
      return finish(state, `${teamLabel(opener)} поделился с ${teamLabel(neighbor)}: обоим +${MODIFIER_AMOUNT}`, [opener.id, neighbor.id]);
    }
    if (msg.choice === 'greedy') {
      addScore(opener, -MODIFIER_AMOUNT);
      return finish(state, `${teamLabel(opener)} пожадничал: −${MODIFIER_AMOUNT}`, [opener.id]);
    }
    return { error: 'Выберите: поделиться или пожадничать' };
  },

  /** «Поменяйтесь баллами слева на право!» — обмен очками двух соседей. */
  swap(room, state, msg) {
    const left = teamById(room, msg.teamId);
    const right = teamById(room, msg.targetId);
    if (!left || !right || left.id === right.id) return { error: 'Выберите две разные команды' };
    swapScores(left, right);
    return finish(state, `${teamLabel(left)} и ${teamLabel(right)} поменялись баллами`, [left.id, right.id]);
  },

  /** «+1000 баллов команде, которая открыла вопрос» — бонус первому нажавшему. */
  'buzz-bonus'(room, state) {
    if (state.resolved) return { text: state.result?.text || '', teamId: null };
    return { error: 'Бонус +1000 выдаётся автоматически первой нажавшей кнопку команде' };
  },

  /** «Игрок, который сидит дальше всех от ведущего, теряет 1000 баллов». */
  'far-penalty'(room, state, msg) {
    const target = teamById(room, msg.teamId) || farthestTeam(room);
    if (!target) return { error: 'В комнате нет команд' };
    addScore(target, -MODIFIER_AMOUNT);
    return finish(state, `${teamLabel(target)} сидит дальше всех от ведущего: −${MODIFIER_AMOUNT}`, [target.id]);
  },

  /** «Плюс на минус!» — верный ответ приносит минус, неверный — плюс. */
  'sign-flip'(room, state) {
    return finish(state, 'Плюс на минус: верный ответ — минус, неверный — плюс', []);
  },

  /** «Обменяйся очками с игроком, который передал тебе вопрос». */
  exchange(room, state, msg) {
    const receiver = teamById(room, msg.teamId) || firstBuzzer(room);
    const sender = teamById(room, msg.targetId);
    if (!receiver || !sender || receiver.id === sender.id) return { error: 'Выберите две разные команды' };
    swapScores(receiver, sender);
    return finish(state, `${teamLabel(receiver)} и ${teamLabel(sender)} обменялись очками`, [receiver.id, sender.id]);
  },

  /** «Забери 1000 баллов у кого угодно!» */
  steal(room, state, msg) {
    const thief = teamById(room, msg.teamId) || firstBuzzer(room);
    const victim = teamById(room, msg.targetId);
    if (!thief) return { error: 'Выберите, кто забирает баллы' };
    if (!victim || victim.id === thief.id) return { error: 'Выберите, у кого забрать баллы' };
    addScore(victim, -MODIFIER_AMOUNT);
    addScore(thief, MODIFIER_AMOUNT);
    return finish(state, `${teamLabel(thief)} забрал ${MODIFIER_AMOUNT} у ${teamLabel(victim)}`, [thief.id, victim.id]);
  },

  /** «Пора охладить пыл лидера (минус 1000)». */
  'leader-penalty'(room, state, msg) {
    const chosen = teamById(room, msg.teamId);
    if (chosen) {
      addScore(chosen, -MODIFIER_AMOUNT);
      return finish(state, `Лидер ${teamLabel(chosen)}: −${MODIFIER_AMOUNT}`, [chosen.id]);
    }
    const leaders = leadersOf(room);
    if (!leaders.length) return { error: 'В игре пока нет лидера' };
    if (leaders.length > 1) {
      return { error: `Ничья за первое место (${leaders.map(teamLabel).join(', ')}) — выберите команду` };
    }
    addScore(leaders[0], -MODIFIER_AMOUNT);
    return finish(state, `Лидер ${teamLabel(leaders[0])}: −${MODIFIER_AMOUNT}`, [leaders[0].id]);
  },
};

/**
 * Применить модификатор текущего вопроса.
 * Возвращает `{ error }` при неверных данных или `{ text, teamId, teamIds }`
 * с описанием изменения очков. Повторное применение запрещено (кроме
 * `sign-flip`, который можно просто отметить).
 */
export function applyModifierAction(room, msg = {}) {
  const state = room.modifier;
  if (!state || typeof state !== 'object') return { error: 'Сейчас нет активного модификатора' };
  if (state.questionId !== room.currentId) return { error: 'Модификатор не относится к текущему вопросу' };
  const kind = msg.kind || state.kind;
  if (kind !== state.kind) return { error: 'Этот модификатор устроен иначе' };
  if (state.resolved && state.kind !== 'sign-flip') return { error: 'Модификатор уже применён' };
  const handler = HANDLERS[state.kind];
  if (!handler) return { error: 'Неизвестный модификатор' };
  return handler(room, state, msg);
}

/**
 * Включена ли инверсия очков («Плюс на минус») на текущем вопросе.
 * Движок использует это при подсчёте вердикта: верно → минус, неверно → плюс.
 */
export function isSignFlipped(room) {
  return Boolean(
    room?.modifier &&
    room.modifier.kind === 'sign-flip' &&
    room.modifier.questionId === room.currentId,
  );
}
