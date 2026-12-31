/**
 * Механика восьми модификаторов из SIQ-архивов.
 *
 * Часть модификаторов решает сама команда на своём телефоне (подкуп соседа,
 * грабёж, подарок), часть ведущий со своего пульта (дальний от ведущего,
 * дальше всех), а часть работает вообще без кнопок:
 *  - «Поменяйтесь баллами» — как только карточка раскрыта, баллы по кругу
 *    переезжают вправо (1←2, 2←3, 3←1);
 *  - «+1000 первому на кнопке» — первая нажавшая кнопку команда получает +1000;
 *  - «Охладить лидера» — как только карточка раскрыта, лидер теряет 1000.
 * «Плюс на минус» переворачивает вердикты ведущего на этом вопросе сам.
 *
 * Здесь же живёт разсадка команд за столом: ведущий в начале игры указывает,
 * кто где сидит, потому что «сосед справа» и «дальше всех» зависят от неё.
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
  siq1r3c3q4: 'gift',
  siq3r3c13q1: 'steal',
  siq3r3c14q4: 'leader-penalty',
});

export const MODIFIER_QUESTION_IDS = Object.freeze(Object.keys(MODIFIERS));

/**
 * Кто принимает решение по механике:
 *  - `team`   — команда на своём экране (подкуп, грабёж, подарок);
 *  - `host`   — ведущий на пульте (дальний от ведущего, дальше всех);
 *  - `auto`   — без кнопок: срабатывает само (обмен баллами, бонус, лидер, плюс на минус).
 */
export const MODIFIER_KINDS = Object.freeze({
  bribe: {
    title: 'Подкуп соседа',
    // Первый вопрос — только «дать баллы соседу или нет»: что именно станет
    // со счётом, команда узнаёт уже после своего выбора.
    rule: 'Открывшая ячейку команда решает, дать ли 1000 баллов игроку справа. Баллы начисляются или списываются после её выбора.',
    actor: 'team',
  },
  swap: {
    title: 'Поменяйтесь баллами',
    rule: 'Как только карточка раскрыта, команды по кругу меняются баллами: каждый получает баллы соседа слева.',
    actor: 'auto',
  },
  'buzz-bonus': {
    title: '+1000 первому на кнопке',
    rule: 'Первая команда, нажавшая кнопку, получает +1000.',
    actor: 'auto',
  },
  'far-penalty': {
    title: 'Дальний от ведущего',
    rule: 'Ведущий сам выбирает команду, которая сидит дальше всех от него, — она теряет 1000 баллов.',
    actor: 'host',
  },
  'sign-flip': {
    title: 'Плюс на минус',
    rule: 'На этом вопросе верный ответ снимает очки, а неверный — добавляет. Работает автоматически.',
    actor: 'auto',
  },
  gift: {
    title: 'Подарок',
    rule: 'Открывшая ячейку команда просто получает +1000 баллов.',
    actor: 'team',
  },
  steal: {
    title: 'Забери 1000',
    rule: 'Открывшая ячейку команда выбирает, у кого из двух других команд забрать 1000 баллов.',
    actor: 'team',
  },
  'leader-penalty': {
    title: 'Охладить лидера',
    rule: 'Как только карточка раскрыта, команда-лидер теряет 1000 баллов. При ничьей ведущий выбирает сам.',
    actor: 'auto',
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

/**
 * Состояние модификатора для клиентов (пульт, экран, телефон).
 * Пока карточка закрыта заглушкой «❄ Модификатор», её механика не раскрывается:
 * клиенты получают только факт «карточка ещё закрыта».
 */
export function modifierView(state, admin = false, revealed = true) {
  if (!state) return null;
  const info = MODIFIER_KINDS[state.kind] || { title: state.kind, rule: '', actor: 'auto' };
  if (!revealed) {
    // Карточка ещё закрыта заглушкой: клиенты не узнают ни вид механики,
    // ни его текст — только что карточка «ещё закрыта».
    return {
      questionId: state.questionId,
      kind: null,
      title: 'Модификатор',
      rule: 'Текст откроется, как только команда нажмёт «ЖМУ КНОПКУ!».',
      actor: 'auto',
      revealed: false,
      resolved: false,
      awaitingHost: false,
      result: null,
      canApply: false,
    };
  }
  return {
    revealed: true,
    questionId: state.questionId,
    kind: state.kind,
    title: info.title,
    rule: info.rule,
    actor: info.actor,
    resolved: Boolean(state.resolved),
    // Ничья лидеров: ждём, кого охладить, — кнопки появляются только у ведущего.
    awaitingHost: Boolean(state.awaitingHost),
    result: state.result
      ? { text: state.result.text, teamIds: [...(state.result.teamIds || [])] }
      : null,
    canApply: Boolean(admin),
  };
}

// ---------- разсадка команд за столом ----------

/**
 * Порядок команд вокруг стола, начиная с команды 1.
 * Первая команда всегда сидит слева, дальше — по часовой стрелке.
 * @param {{ teams: { id: string }[], seats?: string[] | null }} room
 * @returns {string[]} id команд в порядке слева направо
 */
export function seatOrder(room) {
  const ids = (room.teams || []).map((team) => team.id);
  const saved = Array.isArray(room.seats) ? room.seats.filter((id) => ids.includes(id)) : [];
  const order = [...saved];
  // Пока ведущий не задал разсадку, порядок «слева направо» — тот же, что
  // всегда показывал экран: команда 3 слева, команда 2 в центре, команда 1 справа.
  const fallback = [...(room.teams || [])]
    .sort((a, b) => (b.slot ?? 0) - (a.slot ?? 0))
    .map((team) => team.id);
  for (const id of fallback) if (!order.includes(id) && ids.includes(id)) order.push(id);
  for (const id of ids) if (!order.includes(id)) order.push(id);
  return order;
}

/**
 * Нормализовать разсадку из сообщения ведущего.
 * Принимает массив id в порядке слева направо; незнакомые id отбрасываются.
 * @returns {string[] | null} null, если порядок неполный или с повторами
 */
export function normalizeSeats(room, seats) {
  const ids = (room.teams || []).map((team) => team.id);
  if (!Array.isArray(seats) || seats.length !== ids.length) return null;
  const order = seats.map((id) => String(id));
  if (new Set(order).size !== ids.length) return null;
  if (!order.every((id) => ids.includes(id))) return null;
  return order;
}

/** Кто сидит справа от команды (следующий по часовой стрелке). */
export function rightNeighbor(room, team) {
  const order = seatOrder(room);
  const index = order.indexOf(team?.id);
  if (index === -1) return null;
  const neighbor = order[(index + 1) % order.length];
  return room.teams.find((item) => item.id === neighbor) || null;
}

/** Кто сидит слева от команды. */
export function leftNeighbor(room, team) {
  const order = seatOrder(room);
  const index = order.indexOf(team?.id);
  if (index === -1) return null;
  const neighbor = order[(index - 1 + order.length) % order.length];
  return room.teams.find((item) => item.id === neighbor) || null;
}

/** Кто сидит дальше всех от ведущего — последний в разсадке. */
export function farthestFromHost(room) {
  const order = seatOrder(room);
  const id = order[order.length - 1];
  return room.teams.find((team) => team.id === id) || null;
}

/** Есть ли у команды соперники, у которых можно забрать или которым можно подарить. */
export function otherTeams(room, team) {
  return room.teams.filter((item) => item.id !== team?.id);
}

// ---------- изменение очков ----------

const teamById = (room, id) => room.teams.find((team) => team.id === id) || null;
const teamLabel = (team) => `${team.emoji || ''} ${team.name}`.trim();

function addScore(team, delta) {
  team.score += delta;
  team.manuallyScored = true;
}

function finish(state, text, teamIds = []) {
  state.resolved = true;
  state.result = { text, teamIds };
  return { text, teamId: teamIds[0] || null, teamIds };
}

/** «Поменяйтесь баллами слева на право»: каждый получает баллы соседа слева. */
function rotateRight(room) {
  const order = seatOrder(room);
  const scores = new Map(room.teams.map((team) => [team.id, team.score]));
  const changes = [];
  order.forEach((id, index) => {
    const team = teamById(room, id);
    const leftId = order[(index - 1 + order.length) % order.length];
    if (!team || leftId === id) return;
    const next = scores.get(leftId);
    if (next === team.score) return;
    team.score = next;
    team.manuallyScored = true;
    changes.push(team);
  });
  return changes;
}

/** Команды, делящие первое место, — лидеры комнаты. */
function leadersOf(room) {
  const participants = room.teams.filter(isTeamWithResult);
  if (!participants.length) return [];
  const top = Math.max(...participants.map(totalScore));
  return participants.filter((team) => totalScore(team) === top);
}

// ---------- решения команд (с телефона) ----------

/**
 * Применить механику, которую решает команда (подкуп, подарок, грабёж).
 * @returns {{ error?: string, text?: string, teamId?: string | null, teamIds?: string[] }}
 */
export function applyTeamModifier(room, team, msg = {}) {
  const state = room?.modifier;
  if (!state || typeof state !== 'object') return { error: 'Сейчас нет активного модификатора' };
  if (state.questionId !== room.currentId) return { error: 'Модификатор не относится к текущему вопросу' };
  if (state.kind !== 'bribe' && state.kind !== 'gift' && state.kind !== 'steal') {
    return { error: 'Этот модификатор решает ведущий' };
  }
  const actor = teamById(room, msg.teamId) || team;
  if (!actor) return { error: 'Сначала подключитесь' };
  const buzzer = teamById(room, room.buzzOrder?.[0]);
  if (buzzer && buzzer.id !== actor.id) {
    return { error: 'Решает команда, которая открыла ячейку' };
  }
  // Кнопку ещё не нажимали — открывшей считается команда, которая решает.
  if (!buzzer) room.buzzOrder = [actor.id, ...(room.buzzOrder || []).filter((id) => id !== actor.id)];
  if (state.resolved) return { error: 'Модификатор уже применён' };

  if (state.kind === 'gift') {
    addScore(actor, MODIFIER_AMOUNT);
    return finish(state, `${teamLabel(actor)} получает подарок: +${MODIFIER_AMOUNT}`, [actor.id]);
  }

  if (state.kind === 'bribe') {
    if (msg.choice === 'generous') {
      const neighbor = rightNeighbor(room, actor);
      if (!neighbor || neighbor.id === actor.id) return { error: 'Справа никого нет — проверьте разсадку' };
      addScore(neighbor, MODIFIER_AMOUNT);
      addScore(actor, MODIFIER_AMOUNT);
      return finish(state, `${teamLabel(actor)} делится с соседом справа ${teamLabel(neighbor)}: обоим +${MODIFIER_AMOUNT}`,
        [actor.id, neighbor.id]);
    }
    if (msg.choice === 'greedy') {
      addScore(actor, -MODIFIER_AMOUNT);
      return finish(state, `${teamLabel(actor)} пожадничал: −${MODIFIER_AMOUNT}`, [actor.id]);
    }
    return { error: 'Выберите: отдать соседу или пожадничать' };
  }

  // steal: у кого из двух других команд забрать 1000
  const victim = teamById(room, msg.targetId);
  const others = otherTeams(room, actor);
  if (!victim || victim.id === actor.id) return { error: 'Выберите, у кого забрать 1000' };
  if (!others.some((item) => item.id === victim.id)) return { error: 'Этой команды нет за столом' };
  addScore(victim, -MODIFIER_AMOUNT);
  addScore(actor, MODIFIER_AMOUNT);
  return finish(state, `${teamLabel(actor)} забирает ${MODIFIER_AMOUNT} у ${teamLabel(victim)}`, [actor.id, victim.id]);
}

// ---------- действия ведущего ----------

const HOST_HANDLERS = {
  /** «Игрок, который сидит дальше всех от ведущего, теряет 1000 баллов». */
  'far-penalty'(room, state, msg) {
    const target = teamById(room, msg.teamId) || farthestFromHost(room);
    if (!target) return { error: 'В комнате нет команд' };
    addScore(target, -MODIFIER_AMOUNT);
    return finish(state, `${teamLabel(target)} сидит дальше всех от ведущего: −${MODIFIER_AMOUNT}`, [target.id]);
  },
};

/**
 * Применить механику, которую решает ведущий (дальний от ведущего, ничья
 * лидеров). Автоматические механики через это действие не применяются.
 */
export function applyModifierAction(room, msg = {}) {
  const state = room?.modifier;
  if (!state || typeof state !== 'object') return { error: 'Сейчас нет активного модификатора' };
  if (state.questionId !== room.currentId) return { error: 'Модификатор не относится к текущему вопросу' };
  const kind = msg.kind || state.kind;
  if (kind !== state.kind) return { error: 'Этот модификатор устроен иначе' };

  if (state.kind === 'leader-penalty' && msg.kind === 'leader-penalty' && msg.teamId) {
    // Ничья лидеров: ведущий выбирает, кого охладить.
    if (state.resolved) return { error: 'Модификатор уже применён' };
    const chosen = teamById(room, msg.teamId);
    if (!chosen) return { error: 'Команда не найдена' };
    addScore(chosen, -MODIFIER_AMOUNT);
    return finish(state, `Лидер ${teamLabel(chosen)}: −${MODIFIER_AMOUNT}`, [chosen.id]);
  }

  const handler = HOST_HANDLERS[state.kind];
  if (!handler) return { error: 'Этот модификатор решает команда или он срабатывает сам' };
  if (state.resolved) return { error: 'Модификатор уже применён' };
  return handler(room, state, msg);
}

// ---------- автоматические механики ----------

/**
 * Сработало раскрытие карточки: включаются механики, которым не нужны кнопки.
 * Меняет очки местами (swap) и снимает 1000 у лидера (leader-penalty).
 * «Плюс на минус» просто отмечается — движок сам перевернёт вердикты.
 * @returns {{ text: string, teamId?: string | null, teamIds?: string[] } | null}
 */
export function onModifierReveal(room) {
  const state = room?.modifier;
  if (!state || state.resolved) return null;
  if (state.kind === 'swap') {
    const changed = rotateRight(room);
    const text = changed.length
      ? `Команды поменялись баллами по кругу: ${changed.map(teamLabel).join(', ')}`
      : 'Поменялись баллами, но суммы совпали';
    return finish(state, text, changed.map((team) => team.id));
  }
  if (state.kind === 'leader-penalty') {
    const leaders = leadersOf(room);
    if (!leaders.length) return finish(state, 'Лидера нет — «охладить пыл» некого', []);
    if (leaders.length > 1) {
      state.awaitingHost = true;
      return {
        text: `Лидеров несколько (${leaders.map(teamLabel).join(', ')}) — ведущий выбирает, кого охладить`,
        kind: 'modifier',
        teamId: null,
        teamIds: [],
      };
    }
    addScore(leaders[0], -MODIFIER_AMOUNT);
    return finish(state, `Лидер ${teamLabel(leaders[0])}: −${MODIFIER_AMOUNT}`, [leaders[0].id]);
  }
  if (state.kind === 'buzz-bonus') {
    // Бонус за первое нажатие кнопки. До раскрытия карточки он не начислялся,
    // поэтому при раскрытии отдаём его той команде, что уже успела нажать.
    const first = teamById(room, room.buzzOrder?.[0]);
    if (!first) return null;
    addScore(first, MODIFIER_AMOUNT);
    room.buzzBonus = { questionId: state.questionId, teamId: first.id, amount: MODIFIER_AMOUNT };
    return finish(state, `${teamLabel(first)}: +${MODIFIER_AMOUNT} · первый на кнопке`, [first.id]);
  }
  if (state.kind === 'sign-flip') {
    const info = finish(state, 'Плюс на минус: верный ответ — минус, неверный — плюс', []);
    return { ...info, kind: 'modifier' };
  }
  return null;
}

/**
 * Включена ли инверсия очков («Плюс на минус») на текущем вопросе.
 * Движок использует это при подсчёте вердикта: верно → минус, неверно → плюс.
 */
export function isSignFlipped(room) {
  return Boolean(
    room?.modifier &&
    room.modifier.kind === 'sign-flip' &&
    room.modifier.questionId === room.currentId &&
    // Пока карточка закрыта заглушкой, знак ещё не перевернулся.
    (room.modifierRevealed ?? true),
  );
}
