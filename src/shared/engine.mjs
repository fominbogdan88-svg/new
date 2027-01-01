import zoomer from '../data/decks/zoomer.js';
import MEDIA from '../data/media.js';
import { GAME_VERSION, ROOM_VERSION } from './version.mjs';
import { normalizeArchiveMode, archiveLabel } from './archives.mjs';
import { normalizeTheme, THEMES, DEFAULT_THEME } from './themes.mjs';
import {
  applyModifierAction,
  applyTeamModifier,
  createModifierState,
  isSignFlipped,
  modifierView,
  normalizeSeats,
  onModifierReveal,
  seatOrder,
} from './modifiers.mjs';

// В игре всегда один набор вопросов. Старые id колод остаются только для
// совместимости с сохранёнными комнатами, но выбор колоды больше не существует.
export const DEFAULT_DECK_ID = 'zoomer';
export const DECKS = { zoomer };
export const DECK_LIST = [zoomer];
// В отсев финала идут десять тем из банка в 17 вопросов: так поле выбора
// тем выглядит аккуратно (два ряда по пять плиток) и отсев не затягивается.
export const FINAL_POOL_SIZE = 10;
export const TEAM_SLOTS = [
  { color: '#e74c3c', emoji: '🦊' },
  { color: '#3498db', emoji: '⚡' },
  { color: '#2ecc71', emoji: '🐼' },
];

// The board is a classic three-round game. The complete SIQ bank remains in
// `zoomer.js`; each room draws five different themes per round from it.
export const CATEGORIES_PER_ROUND = 5;
// Archive 1 is the package containing «Дора». The other two packages have
// equal probability. A draw is made independently for every board slot.
export const ARCHIVE_WEIGHTS = Object.freeze([0.5, 0.25, 0.25]);
// «Микс» — прежняя случайная раздача по весам 50/25/25; номер архива —
// приоритет тем из присланного .siq-архива. Список живёт в archives.mjs.
import { ARCHIVES as ARCHIVE_LIST } from './archives.mjs';
export { ARCHIVES } from './archives.mjs';
export { THEMES } from './themes.mjs';
export { MODIFIERS, MODIFIER_KINDS, MODIFIER_QUESTION_IDS } from './modifiers.mjs';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand = (n) => {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b % 256);
};
export const randomToken = (len = 20) =>
  rand(len).map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

/** Fisher–Yates shuffle using the same cryptographic random source as rooms. */
function shuffleItems(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = rand(1)[0] % (index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** Return the one-based SIQ archive number attached to a source theme. */
function archiveNumber(category) {
  const configured = Number(category?.archive);
  if (Number.isInteger(configured) && configured >= 1 && configured <= ARCHIVE_WEIGHTS.length) {
    return configured;
  }
  // This fallback keeps rooms created before the archive metadata was added
  // readable. Current imports always have the explicit `archive` field.
  const match = /^siq(\d+)r/.exec(category?.questions?.[0]?.id || '');
  return match ? Number(match[1]) : 1;
}

function drawArchive() {
  // Use the byte directly, not byte % 100: modulo would distort the weights.
  const value = rand(1)[0] / 256;
  if (value < ARCHIVE_WEIGHTS[0]) return 1;
  if (value < ARCHIVE_WEIGHTS[0] + ARCHIVE_WEIGHTS[1]) return 2;
  return 3;
}

function drawOnce(round) {
  const remaining = round.categories.map((category, index) => ({ category, index }));
  const selected = [];
  for (let slot = 0; slot < CATEGORIES_PER_ROUND; slot += 1) {
    const wantedArchive = drawArchive();
    let candidates = remaining.filter((entry) => archiveNumber(entry.category) === wantedArchive);
    if (!candidates.length) candidates = remaining;
    const picked = candidates[rand(1)[0] % candidates.length];
    selected.push(picked.index);
    remaining.splice(remaining.findIndex((entry) => entry.index === picked.index), 1);
  }
  return selected;
}

/**
 * Draw five distinct source themes for one round. Archive choice and theme
 * choice are independent; the draw order is also the display order, so themes
 * from different packages are interleaved instead of being grouped by archive.
 */
function drawCategories(round, archiveMode = 'mix') {
  if (archiveMode === 'mix') return drawOnce(round);
  // Сначала берём темы выбранного архива; если их меньше пяти на раунд,
  // недостающие слоты добираем из остальных архивов.
  const remaining = round.categories.map((category, index) => ({ category, index }));
  const selected = [];
  const take = (predicate) => {
    const candidates = remaining.filter(predicate);
    if (!candidates.length) return false;
    const picked = candidates[rand(1)[0] % candidates.length];
    selected.push(picked.index);
    remaining.splice(remaining.findIndex((entry) => entry.index === picked.index), 1);
    return true;
  };
  while (selected.length < CATEGORIES_PER_ROUND) {
    if (take((entry) => archiveNumber(entry.category) === archiveMode)) continue;
    if (!take(() => true)) break;
  }
  return selected;
}

/**
 * A room keeps its own board. Only the selected categories are playable; all
 * other source categories stay in the imported bank/reserve for later rooms.
 * Порядок карточек внутри темы не перемешивается: на табло цены идут
 * лесенкой по возрастанию номинала, как в классической «Своей игре».
 */
function createShuffleState(deck, archiveMode = 'mix') {
  return {
    categories: deck.rounds.map((round) => drawCategories(round, archiveMode)),
    // Внутри темы вопросы всегда идут лесенкой по номиналу: на табло цены
    // растут сверху вниз (100–500 / 200–1000 / 300–1500), как в «Своей игре».
    questions: deck.rounds.map((round) => round.categories.map((category) =>
      category.questions.map((_, index) => index))),
  };
}

/** Порядок карточек внутри темы: по возрастанию номинала, как в деке. */
function ladderOrder(category) {
  return category.questions
    .map((_, index) => index)
    .sort((a, b) => (category.questions[a].value ?? 0) - (category.questions[b].value ?? 0));
}

const validOrder = (order, length) => Array.isArray(order) && order.length === length &&
  new Set(order).size === length && order.every((index) => Number.isInteger(index) && index >= 0 && index < length);
const validCategorySelection = (order, length) => Array.isArray(order) &&
  order.length === CATEGORIES_PER_ROUND && new Set(order).size === CATEGORIES_PER_ROUND &&
  order.every((index) => Number.isInteger(index) && index >= 0 && index < length);

function ensureShuffleState(room, deck) {
  const state = room.shuffle;
  const valid = state &&
    Array.isArray(state.categories) && state.categories.length === deck.rounds.length &&
    Array.isArray(state.questions) && state.questions.length === deck.rounds.length &&
    deck.rounds.every((round, roundIndex) =>
      validCategorySelection(state.categories[roundIndex], round.categories.length) &&
      Array.isArray(state.questions[roundIndex]) &&
      state.questions[roundIndex].length === round.categories.length &&
      round.categories.every((category, categoryIndex) =>
        validOrder(state.questions[roundIndex][categoryIndex], category.questions.length)));
  if (!valid) {
    room.shuffle = createShuffleState(deck);
    return;
  }
  // Старые комнаты могли сохранить перемешанный порядок карточек — на табло
  // цены всегда идут лесенкой по возрастанию номинала.
  deck.rounds.forEach((round, roundIndex) => {
    round.categories.forEach((category, categoryIndex) => {
      const order = room.shuffle.questions[roundIndex][categoryIndex];
      const ascending = order.every((questionIndex, position) => position === 0 ||
        (category.questions[order[position - 1]]?.value ?? 0) <= (category.questions[questionIndex]?.value ?? 0));
      if (!ascending) room.shuffle.questions[roundIndex][categoryIndex] = ladderOrder(category);
    });
  });
}

/** Original category indices currently on a room's board. */
export function activeCategoryIndices(room, deck = DECKS[DEFAULT_DECK_ID], roundIndex = room.roundIndex) {
  const order = room.shuffle?.categories?.[roundIndex];
  const length = deck.rounds[roundIndex]?.categories.length || 0;
  return validCategorySelection(order, length) ? [...order] : [];
}

/** Questions that can actually be opened in the current room/round. */
export function activeQuestions(room, deck = DECKS[DEFAULT_DECK_ID], roundIndex = room.roundIndex) {
  const round = deck.rounds[roundIndex];
  if (!round) return [];
  return activeCategoryIndices(room, deck, roundIndex)
    .map((categoryIndex) => round.categories[categoryIndex])
    .filter(Boolean)
    .flatMap((category) => category.questions);
}

function isActiveQuestion(room, deck, questionId, roundIndex = room.roundIndex) {
  return activeQuestions(room, deck, roundIndex).some((question) => question.id === questionId);
}

/**
 * Original indices of the themes taking part in the elimination round.
 * Indices stay stable after a theme is removed, so media attachments and
 * reconnects never point at another question. The SIQ bank has 17 themes;
 * `eliminationThemeIndices` выбирает из них десять для отсева.
 */
export function finalPoolIndices(deck) {
  const themes = deck?.final?.themes || [];
  const configured = deck?.final?.eliminationThemeIndices;
  const source = Array.isArray(configured) && configured.length
    ? configured
    : themes.map((_, index) => index);
  return [...new Set(source)]
    .filter((index) => Number.isInteger(index) && index >= 0 && index < themes.length)
    .slice(0, FINAL_POOL_SIZE);
}

const normalizePassword = (value) =>
  String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

export const allQuestions = (deck) => deck.rounds.flatMap((r) => r.categories.flatMap((c) => c.questions));
export const questionById = (deck, id) => allQuestions(deck).find((q) => q.id === id) || null;
export const roundOfQuestion = (deck, id) =>
  deck.rounds.findIndex((r) => r.categories.some((c) => c.questions.some((q) => q.id === id)));

export function createRoom(code = randomToken(5)) {
  const room = {
    code,
    version: ROOM_VERSION,
    deckId: DEFAULT_DECK_ID,
    hostToken: randomToken(24),
    joinPassword: randomToken(4),
    adminPassword: randomToken(8),
    seq: 0,
    stage: 'lobby', // lobby | board | question | final-themes | final-bets | final-question | final-answer | results
    roundIndex: 0,
    answered: [],
    currentId: null,
    answerVisible: false,
    modifierRevealed: false,
    // Отдельная механика модификатора текущего вопроса (см. shared/modifiers.mjs).
    modifier: null,
    buzzBonus: { questionId: null, teamId: null, amount: 0 },
    finalThemeIndex: null,
    // Original deck indices still in the elimination pool and the audit trail.
    finalThemeOrder: [],
    finalEliminated: [],
    finalTurnSlot: null,
    teams: TEAM_SLOTS.map((s, i) => ({
      id: `t${i + 1}`,
      slot: i,
      name: `Команда ${i + 1}`,
      emoji: s.emoji,
      color: s.color,
      score: 0,
      claimed: false,
      manuallyScored: false,
      token: null,
      // У команды может быть сколько угодно телефонов: token — основной
      // (создатель места), members — остальные подключившиеся к ней участники.
      members: [],
      connected: false,
      buzzAt: null,
      answer: '',
      bet: 0,
      betPlaced: false,
      verdict: null,
      finalVerdict: null,
    })),
    buzzOrder: [],
    events: [],
    media: {},
    audioNonce: 0,
    // Разсадка команд за столом: кто где сидит — от этого зависит «сосед справа»
    // и «дальше всех от ведущего». Пусто — порядок по умолчанию: команда 1, 2, 3.
    seats: [],
    // Источник тем для табло: 'mix' — случайный микс, 1..3 — один из .siq-архивов.
    archiveMode: 'mix',
    // Оформление сайта: только визуальный слой, состояние комнаты не трогает.
    theme: DEFAULT_THEME,
    shuffle: createShuffleState(DECKS[DEFAULT_DECK_ID], 'mix'),
  };
  return room;
}

/**
 * Rooms saved before the single-game update may still contain another deck id.
 * Move them to «Своя игра» without losing teams or scores, and restart only the
 * question progress so no old question id can leak into the new deck.
 */
export function normalizeRoom(room) {
  if (!room) return room;
  // Older saved rooms could contain numeric strings. Normalize scores before
  // any arithmetic so manual scoring cannot concatenate strings instead.
  for (const team of room.teams || []) {
    const score = Number(team.score);
    team.score = Number.isFinite(score) ? score : 0;
  }
  if (!DECKS[room.deckId]) {
    room.deckId = DEFAULT_DECK_ID;
    room.roundIndex = 0;
    room.answered = [];
    room.currentId = null;
    room.answerVisible = false;
    resetFinalState(room);
    if (room.stage !== 'lobby' && room.stage !== 'results') room.stage = 'board';
  }
  // Rooms saved by an older build keep their old board and question order.
  // Re-draw the board for the new game while keeping teams, scores and access.
  if (room.version !== ROOM_VERSION) {
    room.version = ROOM_VERSION;
    room.roundIndex = 0;
    room.answered = [];
    room.currentId = null;
    room.answerVisible = false;
    room.buzzOrder = [];
    room.archiveMode = normalizeArchiveMode(room.archiveMode);
    room.shuffle = createShuffleState(DECKS[DEFAULT_DECK_ID], room.archiveMode);
    if (room.stage !== 'lobby' && room.stage !== 'results') room.stage = 'board';
    for (const t of room.teams || []) {
      t.buzzAt = null;
      t.answer = '';
      t.verdict = null;
      t.finalVerdict = null;
      t.bet = 0;
      t.betPlaced = false;
    }
    resetFinalState(room);
  }
  // Комнаты, сохранённые до смены темы по умолчанию, один раз переводим
  // на «Ночь»: иначе в старой комнате сайт выглядел бы по-прежнему зелёным.
  if (room.themeV2 !== true) {
    room.theme = DEFAULT_THEME;
    room.themeV2 = true;
  }
  // Комнаты, сохранённые до «нескольких телефонов на команду», не имеют members.
  for (const team of room.teams || []) {
    if (!Array.isArray(team.members)) team.members = [];
  }
  if (!room.buzzBonus || typeof room.buzzBonus !== 'object') {
    room.buzzBonus = { questionId: null, teamId: null, amount: 0 };
  }
  if (typeof room.modifierRevealed !== 'boolean') room.modifierRevealed = false;
  if (room.modifier && (typeof room.modifier !== 'object' || room.modifier.questionId !== room.currentId)) {
    room.modifier = null;
  }
  room.archiveMode = normalizeArchiveMode(room.archiveMode);
  const seatIds = (room.teams || []).map((team) => team.id);
  room.seats = Array.isArray(room.seats)
    ? seatOrder({ teams: room.teams, seats: room.seats })
    : seatIds;
  ensureShuffleState(room, DECKS[room.deckId]);
  // Rooms saved under the old 16-theme layout can point at a question that is
  // no longer on the active five-theme board. Do not expose that reserve card.
  if (room.currentId && !isActiveQuestion(room, DECKS[room.deckId], room.currentId)) {
    room.currentId = null;
    room.answerVisible = false;
    if (room.stage === 'question') room.stage = 'board';
  }
  normalizeFinalState(room, DECKS[room.deckId]);
  return room;
}

/**
 * Раскрыть карточку-модификатор: показать её текст и один раз включить
 * автоматические механики (обмен баллами, «плюс на минус», охлаждение лидера).
 * Возвращает true, если карточка раскрылась именно сейчас.
 */
function revealModifierCard(room) {
  if (room.modifierRevealed) return false;
  room.modifierRevealed = true;
  pushEvent(room, 'reveal', 'Модификатор раскрыт');
  // «Плюс на минус» включается вместе с раскрытием: если ведущий уже успел
  // поставить вердикты, пересчитываем их в противоположный знак.
  if (room.modifier?.kind === 'sign-flip') {
    const q = questionById(DECKS[room.deckId], room.currentId);
    if (q) {
      for (const team of room.teams) {
        if (team.verdict === 'correct' || team.verdict === 'wrong') {
          team.score += verdictValue(q, team.verdict) * -2;
        }
      }
    }
  }
  const auto = onModifierReveal(room);
  if (auto?.text) pushEvent(room, auto.kind || 'modifier', auto.text, auto.teamId ?? null);
  return true;
}

function pushEvent(room, kind, text, teamId = null) {
  room.seq += 1;
  room.events.push({ id: room.seq, kind, text, teamId, at: Date.now() });
  if (room.events.length > 25) room.events = room.events.slice(-25);
}

function resetQuestionFlags(room) {
  room.buzzOrder = [];
  room.buzzBonus = { questionId: null, teamId: null, amount: 0 };
  room.modifierRevealed = false;
  room.modifier = null;
  for (const t of room.teams) {
    t.buzzAt = null;
    t.answer = '';
    t.verdict = null;
    t.finalVerdict = null;
    t.bet = 0;
    t.betPlaced = false;
  }
}

/** Return the score produced by one verdict. */
function verdictValue(question, verdict) {
  if (!verdict || verdict === 'zero') return 0;
  const value = Number(question.value);
  if (!Number.isFinite(value)) return 0;
  return verdict === 'correct' ? value : -value;
}

function resetFinalState(room) {
  room.finalThemeIndex = null;
  room.finalThemeOrder = [];
  room.finalEliminated = [];
  room.finalTurnSlot = null;
}

function claimedFinalSlots(room) {
  return room.teams
    .filter((team) => team.claimed)
    .map((team) => team.slot)
    .sort((a, b) => a - b);
}

function nextFinalSlot(room, fromSlot) {
  const slots = claimedFinalSlots(room);
  if (!slots.length) return null;
  if (fromSlot === null || fromSlot === undefined) return slots[0];
  return slots.find((slot) => slot > fromSlot) ?? slots[0];
}

function currentFinalTeam(room) {
  if (room.finalTurnSlot === null || room.finalTurnSlot === undefined) return null;
  return room.teams.find((team) => team.slot === room.finalTurnSlot && team.claimed) || null;
}

/** Keep the turn valid if a team leaves or joins during the elimination. */
function repairFinalTurn(room) {
  if (room.stage !== 'final-themes') return;
  const slots = claimedFinalSlots(room);
  if (!slots.length) {
    room.finalTurnSlot = null;
    return;
  }
  if (!currentFinalTeam(room)) room.finalTurnSlot = nextFinalSlot(room, room.finalTurnSlot);
}

/** Migrate rooms saved before team elimination without resetting live pools. */
function normalizeFinalState(room, deck) {
  if (!Array.isArray(room.finalThemeOrder)) room.finalThemeOrder = [];
  if (!Array.isArray(room.finalEliminated)) room.finalEliminated = [];
  const validIndices = new Set((deck.final?.themes || []).map((_, index) => index));
  room.finalThemeOrder = room.finalThemeOrder.filter((index) => validIndices.has(index));
  room.finalEliminated = room.finalEliminated.filter((index) => validIndices.has(index));

  // A manually restored/old final-themes room gets a fresh shuffled pool.
  if (room.stage === 'final-themes') room.finalThemeIndex = null;
  if (room.stage === 'final-themes' && room.finalThemeOrder.length === 0 && room.finalEliminated.length === 0) {
    room.finalThemeOrder = shuffleItems(finalPoolIndices(deck));
  }
  if (room.finalThemeOrder.length === 0 && Number.isInteger(room.finalThemeIndex) && validIndices.has(room.finalThemeIndex)) {
    room.finalThemeOrder = [room.finalThemeIndex];
  }
  if (room.finalThemeIndex !== null && room.finalThemeIndex !== undefined && !validIndices.has(room.finalThemeIndex)) {
    room.finalThemeIndex = null;
  }
  repairFinalTurn(room);
}

function accessFor(room) {
  return { joinPassword: room.joinPassword || '', adminPassword: room.adminPassword || '' };
}

// Rooms created before passwords were introduced are recovered only through
// the existing host token. The new passwords are sent privately in `auth`.
function ensureLegacyAccess(room) {
  if (!room.joinPassword) room.joinPassword = randomToken(4);
  if (!room.adminPassword) room.adminPassword = randomToken(8);
}

const finalKey = (deckId, index) => `final-${deckId}-${index}`;

const mediaListValue = (value) => Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [];
const uniqueMedia = (values) => [...new Set(values.filter(Boolean))];

/**
 * SIQ questions can contain several pictures and a separate picture in the
 * answer. Keep the original single image/audio fields for older clients, and
 * add galleries without ever exposing answer media before the answer is open.
 */
function mediaFor(room, key, source, includeAnswer = false) {
  const own = room.media?.[key] || {};
  const stored = MEDIA[key] || {};
  const original = source || {};
  const images = uniqueMedia([
    ...mediaListValue(own.image),
    ...mediaListValue(stored.images || stored.image),
    ...mediaListValue(original.images || original.image),
  ]);
  const audios = uniqueMedia([
    ...mediaListValue(own.audio),
    ...mediaListValue(stored.audios || stored.audio),
    ...mediaListValue(original.audios || original.audio),
  ]);
  const answerImages = includeAnswer ? uniqueMedia([
    ...mediaListValue(stored.answerImages || stored.answerImage),
    ...mediaListValue(original.answerImages || original.answerImage),
  ]) : [];
  const answerAudios = includeAnswer ? uniqueMedia([
    ...mediaListValue(stored.answerAudios || stored.answerAudio),
    ...mediaListValue(original.answerAudios || original.answerAudio),
  ]) : [];
  return {
    image: images[0] || null,
    audio: audios[0] || null,
    images,
    audios,
    ...(includeAnswer ? {
      answerImage: answerImages[0] || null,
      answerAudio: answerAudios[0] || null,
      answerImages,
      answerAudios,
    } : {}),
  };
}

/** Список всех вопросов колоды для прикрепления файлов (только ведущему). */
function mediaList(room, deck) {
  const item = (key, label, source) => ({ key, label, ...mediaFor(room, key, source) });
  return [
    ...deck.rounds.flatMap((round, r) => round.categories.flatMap((c) =>
      c.questions.map((q) => item(q.id, `Раунд ${r + 1} · ${c.name} · ${q.value} — ${q.question.slice(0, 60)}`, q)))),
    ...deck.final.themes.map((theme, i) => item(finalKey(room.deckId, i), `Финал · ${theme.theme}`, theme)),
  ];
}

/**
 * View of the room for one connection. Tokens are never sent.
 *  - host (admin panel): everything, including answers;
 *  - screen (common display): game content only, no team answers or bets;
 *  - team (phone): the question plus its own answer and bet;
 *  - anonymous: only the lobby data needed to join.
 */
export function publicRoom(room, viewer = null) {
  normalizeRoom(room);
  const isHost = viewer?.role === 'host' && viewer.token === room.hostToken;
  const own = viewer?.role === 'team'
    ? room.teams.find((t) => t.id === viewer.teamId && (
      (t.token && t.token === viewer.token) ||
      (Array.isArray(t.members) && t.members.some((member) => member?.token === viewer.token))
    )) || null
    : null;
  const admin = isHost && viewer.view !== 'screen';
  const insider = isHost || viewer?.role === 'screen' || Boolean(own);
  const deck = DECKS[room.deckId];
  const round = deck.rounds[room.roundIndex];
  const inFinal = room.stage === 'final-question' || room.stage === 'final-answer';
  const finalPool = Array.isArray(room.finalThemeOrder)
    ? room.finalThemeOrder.filter((index) => Number.isInteger(index) && index >= 0 && index < deck.final.themes.length)
    : [];
  const activeFinalThemes = finalPool.map((index) => deck.final.themes[index]).filter(Boolean);
  const finalTurnTeam = room.stage === 'final-themes' ? currentFinalTeam(room) : null;

  const buzzBonus = room.buzzBonus || { questionId: null, teamId: null, amount: 0 };
  // Механика модификатора текущего вопроса: правило видят все, применять может ведущий.
  const modifier = modifierView(room.modifier, admin, room.modifierRevealed);

  const boardQuestion = (q) => ({
    id: q.id,
    value: q.value,
    sourceModifier: Boolean(q.sourceModifier),
  });

  let question = null;
  if (insider && room.stage === 'question') {
    const q = questionById(deck, room.currentId);
    if (q) {
      const modifierHidden = Boolean(q.sourceModifier) && !room.modifierRevealed;
      question = {
        id: q.id,
        sourceModifier: Boolean(q.sourceModifier),
        category: round.categories.find((c) => c.questions.some((x) => x.id === q.id))?.name || '',
        value: q.value,
        // Карточка-модификатор сначала показывается заглушкой: текст открывается
        // только после нажатия кнопки на пульте или на телефоне.
        modifierHidden,
        question: modifierHidden ? 'Это модификатор. Нажмите кнопку, чтобы открыть его текст.' : q.question,
        answer: admin || room.answerVisible ? q.answer : null,
        answerMissing: Boolean((admin || room.answerVisible) && !q.answer),
        ...mediaFor(room, q.id, q, admin || room.answerVisible),
      };
    }
  }

  let finalCurrent = null;
  const selectedFinalIndex = Number.isInteger(room.finalThemeIndex) ? room.finalThemeIndex : null;
  const theme = selectedFinalIndex === null ? null : deck.final.themes[selectedFinalIndex];
  if (insider && theme) {
    const shown = admin || inFinal;
    finalCurrent = {
      theme: theme.theme,
      question: shown ? theme.question : null,
      answer: admin || (inFinal && room.answerVisible) ? theme.answer : null,
      answerMissing: Boolean((admin || (inFinal && room.answerVisible)) && !theme.answer),
      ...(shown
        ? mediaFor(room, finalKey(room.deckId, selectedFinalIndex), theme, admin || (inFinal && room.answerVisible))
        : { image: null, audio: null, images: [], audios: [] }),
    };
  }

  const board = insider && round
    ? activeCategoryIndices(room, deck).map((categoryIndex) => {
      const category = round.categories[categoryIndex];
      if (!category) return null;
      // Старые комнаты могли сохранить перемешанный порядок — приводим к лесенке.
      const saved = room.shuffle?.questions?.[room.roundIndex]?.[categoryIndex];
      const isLadder = Array.isArray(saved) && saved.length === category.questions.length &&
        saved.every((index, position) => position === 0 ||
          (category.questions[saved[position - 1]]?.value ?? 0) <= (category.questions[index]?.value ?? 0));
      const order = isLadder ? saved : ladderOrder(category);
      return {
        id: `r${room.roundIndex}c${categoryIndex}`,
        name: category.name,
        source: category.source || null,
        archive: archiveNumber(category),
        questions: order.map((questionIndex) => category.questions[questionIndex]).filter(Boolean).map(boardQuestion),
      };
    })
      .filter(Boolean)
    : [];

  return {
    code: room.code,
    gameVersion: GAME_VERSION,
    deckId: room.deckId,
    deckTitle: deck.title,
    // Пароль команд показывают только ведущий и общий экран.
    joinPassword: isHost || viewer?.role === 'screen' ? room.joinPassword : null,
    roundCount: deck.rounds.length,
    categoriesPerRound: CATEGORIES_PER_ROUND,
    // Источник тем: 'mix' или номер .siq-архива; список — для кнопки в углу.
    archiveMode: normalizeArchiveMode(room.archiveMode),
    archives: ARCHIVE_LIST,
    // Оформление сайта (общее для всех экранов комнаты) и список вариантов.
    theme: normalizeTheme(room.theme),
    themes: THEMES,
    // Password entry is mandatory even for rooms saved before this feature.
    joinPasswordRequired: true,
    adminPasswordRequired: true,
    stage: room.stage,
    roundIndex: room.roundIndex,
    answered: room.answered,
    currentId: room.currentId,
    answerVisible: room.answerVisible,
    modifierRevealed: Boolean(room.modifierRevealed),
    modifier: insider ? modifier : null,
    // Разсадка команд за столом (слева направо) — её видит и экран, и телефон.
    seats: insider ? seatOrder(room) : [],
    audioNonce: room.audioNonce || 0,
    finalThemeIndex: selectedFinalIndex,
    board,
    question,
    final: insider ? {
      // Only themes still in the pool are sent. Eliminated themes disappear
      // from every client instead of remaining as disabled choices.
      themes: activeFinalThemes.map((theme) => theme.theme),
      themeIndices: finalPool,
      current: finalCurrent,
      remaining: activeFinalThemes.length,
      bankSize: deck.final.themes.length,
      turnSlot: finalTurnTeam?.slot ?? null,
      turnTeamId: finalTurnTeam?.id ?? null,
    } : {
      themes: [], themeIndices: [], current: null, remaining: 0, bankSize: 0,
      turnSlot: null, turnTeamId: null,
    },
    mediaList: admin ? mediaList(room, deck) : null,
    teams: room.teams.map((t) => {
      const mine = own?.id === t.id;
      return {
        id: t.id,
        slot: t.slot,
        name: t.name,
        emoji: t.emoji,
        color: t.color,
        score: t.score,
        claimed: t.claimed,
        manuallyScored: Boolean(t.manuallyScored),
        connected: t.connected,
        // Сколько телефонов подключено к команде: 0 — места ещё никто не занял.
        memberCount: t.claimed ? 1 + (Array.isArray(t.members) ? t.members.length : 0) : 0,
        buzzAt: t.buzzAt,
        answer: admin || mine ? t.answer : '',
        bet: admin || mine || room.stage === 'results' ? t.bet : 0,
        betPlaced: Boolean(t.betPlaced),
        verdict: t.verdict,
        finalVerdict: t.finalVerdict,
      };
    }),
    buzzOrder: room.buzzOrder,
    buzzBonus: insider ? {
      questionId: buzzBonus.questionId || null,
      teamId: buzzBonus.teamId || null,
      amount: Number(buzzBonus.amount) || 0,
    } : { questionId: null, teamId: null, amount: 0 },
    events: room.events,
    seq: room.seq,
  };
}

function finalThemeIndexFromMessage(room, msg) {
  if (msg.poolIndex !== undefined) {
    const poolIndex = Number(msg.poolIndex);
    return Number.isInteger(poolIndex) ? room.finalThemeOrder[poolIndex] : null;
  }
  const rawIndex = msg.themeIndex ?? msg.index;
  if (rawIndex === undefined || rawIndex === null || rawIndex === '') return null;
  const index = Number(rawIndex);
  return Number.isInteger(index) ? index : null;
}

/**
 * Remove one theme and advance the fixed slot-based turn: 1 → 2 → 3 → 1.
 * A host can perform the same action as a fallback for a disconnected phone;
 * phone actions are accepted only from the team whose turn it is.
 */
function eliminateFinalTheme(room, msg, actorTeam, hostFallback = false) {
  if (room.stage !== 'final-themes') return null;
  if (!Array.isArray(room.finalThemeOrder)) room.finalThemeOrder = [];
  if (room.finalThemeOrder.length <= 1) return null;

  const turnTeam = currentFinalTeam(room);
  if (!hostFallback) {
    if (!actorTeam || !actorTeam.claimed) return { t: 'error', message: 'Сначала подключите команду' };
    if (!turnTeam || turnTeam.id !== actorTeam.id) {
      return {
        t: 'error',
        message: turnTeam ? `Сейчас ход команды ${turnTeam.name}` : 'Сейчас нет команды, которая может убрать тему',
      };
    }
  }

  const index = finalThemeIndexFromMessage(room, msg);
  const poolPosition = room.finalThemeOrder.indexOf(index);
  if (index === null || poolPosition === -1) {
    return { t: 'error', message: 'Этой темы уже нет в пуле' };
  }

  // The host fallback acts for the current team, preserving the same turn order.
  const actingTeam = hostFallback ? turnTeam : actorTeam;
  const [removedIndex] = room.finalThemeOrder.splice(poolPosition, 1);
  if (!room.finalEliminated.includes(removedIndex)) room.finalEliminated.push(removedIndex);
  const removedTheme = DECKS[room.deckId].final.themes[removedIndex];
  pushEvent(
    room,
    'final-eliminate',
    `${actingTeam ? `${actingTeam.emoji} ${actingTeam.name}` : 'Ведущий'}: тема «${removedTheme.theme}» убрана`,
    actingTeam?.id || null,
  );

  if (room.finalThemeOrder.length === 1) {
    room.finalThemeIndex = room.finalThemeOrder[0];
    room.stage = 'final-bets';
    room.finalTurnSlot = null;
    resetQuestionFlags(room);
    const remainingTheme = DECKS[room.deckId].final.themes[room.finalThemeIndex] || removedTheme;
    pushEvent(room, 'final', `Осталась тема «${remainingTheme.theme}». Команды делают ставки`);
  } else {
    room.finalTurnSlot = nextFinalSlot(room, actingTeam?.slot ?? room.finalTurnSlot);
  }
  return null;
}

/**
 * Pure-ish mutation entry point shared by Node server and Cloudflare Durable Object.
 * Returns { room, response, broadcasts } where `response` goes only to the caller.
 */
export function handleAction(room, msg, auth = null, connectedSlots = null) {
  if (!room) return { room: null, response: { t: 'error', message: 'Комната не найдена' } };
  normalizeRoom(room);
  // Признак начала вопроса: normalizeRoom может закрыть вопрос, если его
  // карточки нет на активном табло. Такие «зависшие» команды не выполняем.
  if (msg?.t === 'host:modifier' && room.stage !== 'question') {
    return { room, response: { t: 'error', message: 'Сейчас нет открытого вопроса' } };
  }
  const ok = { room, response: null };
  const isHost = () => auth?.role === 'host' && auth.token === room.hostToken;
  // Команда, к которой относится это соединение: либо основной телефон
  // (team.token), либо любой из дополнительных участников (team.members).
  const teamForToken = (team, token) => Boolean(
    team && token && (
      team.token === token ||
      (Array.isArray(team.members) && team.members.some((member) => member && member.token === token))
    ),
  );
  const teamOf = () => {
    if (auth?.role !== 'team' || !auth.token) return null;
    return room.teams.find((t) => t.id === auth.teamId && teamForToken(t, auth.token)) || null;
  };
  if (connectedSlots) {
    room.teams.forEach((t) => { t.connected = connectedSlots.has(t.slot); });
  }

  switch (msg.t) {
    case 'auth': {
      const isHostToken = msg.token && msg.token === room.hostToken;
      if (isHostToken) ensureLegacyAccess(room);
      const isAdminPassword = msg.token && room.adminPassword && msg.token === room.adminPassword;
      const wantsScreen = msg.view === 'screen';
      if (isHostToken || (isAdminPassword && !wantsScreen)) {
        const viewer = { role: 'host', view: wantsScreen ? 'screen' : 'admin', token: room.hostToken, teamId: null, slot: null };
        return {
          room,
          response: {
            t: 'authed', role: 'host', publicRoom: publicRoom(room, viewer),
            token: room.hostToken, access: accessFor(room),
          },
          authPatch: viewer,
        };
      }
      // The common screen may connect with the team password: read-only.
      if (wantsScreen && msg.token && msg.token === room.joinPassword) {
        const viewer = { role: 'screen', view: 'screen', token: null, teamId: null, slot: null };
        return {
          room,
          response: {
            t: 'authed', role: 'screen', publicRoom: publicRoom(room, viewer),
            access: { joinPassword: room.joinPassword, adminPassword: '' },
          },
          authPatch: viewer,
        };
      }
      const team = !wantsScreen && room.teams.find((t) => teamForToken(t, msg.token));
      if (team) {
        const viewer = { role: 'team', view: null, token: team.token, teamId: team.id, slot: team.slot };
        return {
          room,
          response: { t: 'authed', role: 'team', teamId: team.id, slot: team.slot, publicRoom: publicRoom(room, viewer) },
          authPatch: viewer,
        };
      }
      return { room, response: { t: 'error', message: wantsScreen || isAdminPassword ? 'Неверный пароль' : 'Сессия не найдена' } };
    }
    case 'host:set-deck': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'lobby') return ok;
      // Compatibility with old clients: a deck request can never select another game.
      room.deckId = DEFAULT_DECK_ID;
      room.answered = [];
      room.roundIndex = 0;
      room.stage = 'lobby';
      resetFinalState(room);
      pushEvent(room, 'system', `Игра: ${DECKS[DEFAULT_DECK_ID].title}`);
      return ok;
    }
    case 'host:set-access': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const joinPassword = normalizePassword(msg.joinPassword);
      const adminPassword = normalizePassword(msg.adminPassword);
      if (joinPassword.length < 4 || adminPassword.length < 4) {
        return { room, response: { t: 'error', message: 'Оба пароля должны содержать минимум 4 символа' } };
      }
      if (joinPassword === adminPassword) {
        return { room, response: { t: 'error', message: 'Пароль команд и пароль админа должны различаться' } };
      }
      room.joinPassword = joinPassword;
      room.adminPassword = adminPassword;
      pushEvent(room, 'system', 'Пароли доступа обновлены');
      return ok;
    }
    case 'host:start': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'lobby') return ok;
      room.stage = 'board';
      room.roundIndex = 0;
      room.answered = [];
      room.currentId = null;
      room.answerVisible = false;
      resetFinalState(room);
      resetQuestionFlags(room);
      pushEvent(room, 'start', 'Шоу началось!');
      return ok;
    }
    case 'host:select': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'board') return ok;
      const deck = DECKS[room.deckId];
      const q = questionById(deck, msg.qId);
      if (!q || room.answered.includes(q.id)) return ok;
      if (roundOfQuestion(deck, q.id) !== room.roundIndex) return ok;
      // A question from the preserved SIQ reserve is not playable until a
      // future room draws its theme. This prevents stale/hidden cells opening.
      if (!isActiveQuestion(room, deck, q.id)) return ok;
      room.currentId = q.id;
      room.answerVisible = false;
      room.stage = 'question';
      resetQuestionFlags(room);
      room.modifierRevealed = false;
      // У карточки-модификатора своя механика: состояние создаётся сразу,
      // но текст и действие открываются только после раскрытия карточки.
      room.modifier = createModifierState(q.id);
      pushEvent(room, 'question', `Вопрос ${q.value}`);
      return ok;
    }
    case 'host:modifier': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || !room.modifier) return ok;
      // Карточка раскрывается сама от нажатия «ЖМУ КНОПКУ!» или показа ответа;
      // пока она закрыта, механика не применяется (иначе она утекла бы раньше).
      if (!room.modifierRevealed) {
        return { room, response: { t: 'error', message: 'Карточка-модификатор ещё закрыта' } };
      }
      const applied = applyModifierAction(room, msg);
      if (applied.error) return { room, response: { t: 'error', message: applied.error } };
      if (applied.text) pushEvent(room, 'modifier', applied.text, applied.teamId);
      return ok;
    }
    case 'host:modifier-info': {
      // Пульт может запросить правило модификатора без его применения.
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      return ok;
    }
    case 'host:reveal-modifier': {
      // Запасной путь для старых клиентов: кнопки «раскрыть» в интерфейсе нет,
      // карточка открывается сама от нажатия «ЖМУ КНОПКУ!» или показа ответа.
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      if (!q?.sourceModifier) return ok;
      revealModifierCard(room);
      return ok;
    }
    case 'host:reveal': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
      // Отдельной кнопки «раскрыть модификатор» нет: карточка открывается сама —
      // от первого нажатия «ЖМУ КНОПКУ!» или когда ведущий показывает ответ.
      const shown = questionById(DECKS[room.deckId], room.currentId);
      if (shown?.sourceModifier && !room.modifierRevealed) revealModifierCard(room);
      room.answerVisible = true;
      pushEvent(room, 'reveal', 'Правильный ответ открыт');
      return ok;
    }
    case 'host:hide': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
      room.answerVisible = false;
      pushEvent(room, 'hide', 'Правильный ответ скрыт');
      return ok;
    }
    case 'host:verdict': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || !room.currentId) return ok;
      const team = room.teams.find((t) => t.id === msg.teamId);
      if (!team) return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      if (!q) return ok;
      const next = msg.verdict === 'correct' ? 'correct'
        : msg.verdict === 'wrong' ? 'wrong'
          : msg.verdict === 'zero' ? 'zero' : null;
      // «Плюс на минус»: на этом вопросе верный ответ снимает очки, неверный — добавляет.
      const flip = isSignFlipped(room) ? -1 : 1;
      const delta = (verdictValue(q, next) - verdictValue(q, team.verdict)) * flip;
      team.verdict = next;
      team.score += delta;
      if (next === 'correct' || next === 'wrong') {
        const value = verdictValue(q, next) * flip;
        pushEvent(room, next, `${team.name}: ${value > 0 ? '+' : '−'}${Math.abs(value)}`, team.id);
      } else if (next === 'zero') {
        pushEvent(room, 'score', `${team.name}: 0 · вердикт ноль`, team.id);
      }
      return ok;
    }
    case 'host:score': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const team = room.teams.find((t) => t.id === msg.teamId);
      const delta = Math.round(Number(msg.delta));
      if (!Number.isFinite(delta) || Math.abs(delta) > 1_000_000) {
        return { room, response: { t: 'error', message: 'Неверная сумма очков' } };
      }
      if (!team || delta === 0) return ok;
      team.manuallyScored = true;
      team.score += delta;
      pushEvent(room, 'score', `${team.name}: ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, team.id);
      return ok;
    }
    case 'host:rename-team': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const team = room.teams.find((t) => t.id === msg.teamId);
      const name = String(msg.name || '').trim().slice(0, 24);
      if (!team) return ok;
      if (!name) return { room, response: { t: 'error', message: 'Введите название команды' } };
      team.name = name;
      pushEvent(room, 'system', `Команда переименована: ${name}`, team.id);
      return ok;
    }
    case 'host:kick-team': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const team = room.teams.find((t) => t.id === msg.teamId);
      if (!team || !team.claimed) return ok;
      const name = team.name;
      // Match the archive: revoke the session and free the slot without
      // destroying the team's score or the current round state.
      team.token = null;
      team.members = [];
      team.claimed = false;
      team.connected = false;
      if (room.stage === 'final-themes' && room.finalTurnSlot === team.slot) {
        room.finalTurnSlot = nextFinalSlot(room, team.slot);
      }
      pushEvent(room, 'system', `${team.emoji} ${name} отключена`, team.id);
      return ok;
    }
    case 'host:close': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || !room.currentId) return ok;
      if (!room.answered.includes(room.currentId)) room.answered.push(room.currentId);
      room.currentId = null;
      room.answerVisible = false;
      room.stage = 'board';
      resetQuestionFlags(room);
      return ok;
    }
    case 'host:set-seats': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      // Разсадку задают в начале игры, пока идёт подготовка или табло раунда.
      if (room.stage !== 'lobby' && room.stage !== 'board') {
        return { room, response: { t: 'error', message: 'Разсадку меняют до открытия вопроса' } };
      }
      const order = normalizeSeats(room, msg.seats);
      if (!order) return { room, response: { t: 'error', message: 'Укажите все три команды без повторов' } };
      room.seats = order;
      const names = order.map((id) => room.teams.find((team) => team.id === id))
        .filter(Boolean).map((team) => `${team.emoji || ''} ${team.name}`.trim());
      pushEvent(room, 'system', `Разсадка команд: ${names.join(' → ')}`);
      return ok;
    }
    case 'host:set-theme': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const next = normalizeTheme(msg.theme);
      if (room.theme === next) return ok;
      // Меняется только оформление: очки, отыгранные вопросы, табло, ставки
      // и финал остаются точно такими же.
      room.theme = next;
      pushEvent(room, 'system', `Оформление: ${THEMES.find((item) => item.id === next)?.label || next}`);
      return ok;
    }
    case 'host:set-archive': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      // Пока открыт вопрос или идёт финал, менять набор тем нельзя.
      if (room.stage !== 'lobby' && room.stage !== 'board') return ok;
      const deck = DECKS[room.deckId];
      const round = deck.rounds[room.roundIndex];
      if (!round) return ok;
      const mode = normalizeArchiveMode(msg.archive ?? msg.archiveMode ?? msg.mode);
      // В текущем раунде уже сыграны вопросы — набор тем зафиксирован.
      const started = activeCategoryIndices(room, deck).some((categoryIndex) =>
        (round.categories[categoryIndex]?.questions || []).some((q) => room.answered.includes(q.id)));
      if (started) {
        return { room, response: { t: 'error', message: 'В раунде уже сыграны вопросы — сменить архив можно перед началом раунда' } };
      }
      room.archiveMode = mode;
      // Пересобираем табло текущего и всех будущих раундов из выбранного архива;
      // сыгранные раунды и порядок карточек (лесенка номиналов) не трогаем.
      deck.rounds.forEach((target, r) => {
        if (r < room.roundIndex) return;
        room.shuffle.categories[r] = drawCategories(target, mode);
      });
      pushEvent(room, 'system', `Темы: ${archiveLabel(mode)}`);
      return ok;
    }
    case 'host:next-round': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'board') return ok;
      const deck = DECKS[room.deckId];
      if (room.roundIndex >= deck.rounds.length - 1) {
        const pool = shuffleItems(finalPoolIndices(deck));
        room.finalThemeOrder = pool;
        room.finalEliminated = [];
        room.finalThemeIndex = null;
        room.finalTurnSlot = claimedFinalSlots(room)[0] ?? null;
        resetQuestionFlags(room);
        if (pool.length === 1) {
          room.finalThemeIndex = pool[0];
          room.finalTurnSlot = null;
          room.stage = 'final-bets';
          pushEvent(room, 'final', `Финал! Тема: ${deck.final.themes[pool[0]].theme}. Команды делают ставки`);
        } else if (pool.length > 1) {
          room.stage = 'final-themes';
          pushEvent(room, 'final', `Финал! В пуле ${pool.length} тем. Команды по очереди убирают темы`);
        } else {
          room.finalTurnSlot = null;
          room.stage = 'results';
          pushEvent(room, 'results', 'В базе финала нет доступных тем');
        }
      } else {
        room.roundIndex += 1;
        room.stage = 'board';
        resetQuestionFlags(room);
        pushEvent(room, 'round', `Раунд ${room.roundIndex + 1}`);
      }
      return ok;
    }
    case 'host:final-eliminate':
    case 'host:final-theme': {
      // `host:final-theme` is kept as a protocol alias, but it no longer
      // selects a theme directly: the host also removes one theme per turn.
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const error = eliminateFinalTheme(room, msg, null, true);
      return error ? { room, response: error } : ok;
    }
    case 'host:final-open': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'final-bets') return ok;
      room.stage = 'final-question';
      pushEvent(room, 'final-question', 'Финальный вопрос открыт');
      return ok;
    }
    case 'host:final-reveal': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'final-question' && room.stage !== 'final-answer') return ok;
      room.stage = 'final-answer';
      room.answerVisible = true;
      pushEvent(room, 'reveal', 'Ответ финала открыт');
      return ok;
    }
    case 'host:final-hide': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'final-answer') return ok;
      room.answerVisible = false;
      return ok;
    }
    case 'host:set-media': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const kind = msg.kind === 'audio' ? 'audio' : msg.kind === 'image' ? 'image' : null;
      const key = String(msg.key || '');
      if (!kind || !mediaList(room, DECKS[room.deckId]).some((item) => item.key === key)) return ok;
      const url = msg.url ? String(msg.url).trim() : '';
      if (url && (url.length > 500 || !/^(https?:\/\/|\/(?!\/))/.test(url))) {
        return { room, response: { t: 'error', message: 'Ссылка должна начинаться с https:// или /' } };
      }
      room.media = room.media || {};
      const entry = { ...room.media[key] };
      if (url) entry[kind] = url;
      else delete entry[kind];
      room.media[key] = entry;
      return ok;
    }
    case 'host:replay-audio': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      room.audioNonce = (room.audioNonce || 0) + 1;
      return ok;
    }
    case 'host:final-verdict': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'final-answer') return ok;
      const team = room.teams.find((t) => t.id === msg.teamId);
      if (!team) return ok;
      const next = msg.verdict === 'correct' ? 'correct' : msg.verdict === 'wrong' ? 'wrong' : null;
      const delta = (next === 'correct' ? team.bet : next === 'wrong' ? -team.bet : 0) -
        (team.finalVerdict === 'correct' ? team.bet : team.finalVerdict === 'wrong' ? -team.bet : 0);
      team.finalVerdict = next;
      team.score += delta;
      if (next) pushEvent(room, next, `${team.name}: ${next === 'correct' ? '+' : '−'}${team.bet}`, team.id);
      return ok;
    }
    case 'host:finish': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'final-question' && room.stage !== 'final-answer') return ok;
      room.stage = 'results';
      pushEvent(room, 'results', 'Игра окончена! Объявляем победителя');
      return ok;
    }
    case 'host:restart': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      room.stage = 'board';
      room.roundIndex = 0;
      room.answered = [];
      room.currentId = null;
      room.answerVisible = false;
      resetFinalState(room);
      for (const t of room.teams) {
        t.score = 0;
        t.manuallyScored = false;
      }
      resetQuestionFlags(room);
      pushEvent(room, 'start', 'Новая игра!');
      return ok;
    }
    case 'join': {
      const suppliedPassword = normalizePassword(msg.password);
      if (!room.joinPassword || suppliedPassword !== room.joinPassword) {
        return {
          room,
          response: {
            t: 'error',
            message: room.joinPassword
              ? 'Неверный пароль для подключения команды'
              : 'Пароль еще не настроен. Ведущий должен войти в админ-пульт и сохранить пароли.',
          },
        };
      }
      // Количество участников не ограничено: к занятой команде может
      // присоединиться ещё один телефон (и ещё один, и ещё).
      let slot = Number.isInteger(msg.slot) ? msg.slot : room.teams.findIndex((t) => !t.claimed);
      if (slot < 0 || slot > 2) slot = room.teams.findIndex((t) => !t.claimed);
      if (slot < 0) {
        // Все три места заняты, а команду не выбрали — просим выбрать.
        return { room, response: { t: 'error', message: 'Все 3 команды уже заняты — выберите, к какой присоединиться' } };
      }
      const team = room.teams[slot];
      if (!Array.isArray(team.members)) team.members = [];
      const alreadyMember = Boolean(auth?.role === 'team' && auth.teamId === team.id && teamForToken(team, auth.token));
      if (alreadyMember) {
        // Этот же телефон переподключается к своей команде — токен не меняем.
        const token = auth.token;
        return {
          room,
          response: { t: 'joined', teamId: team.id, slot, token, publicRoom: publicRoom(room, { role: 'team', teamId: team.id, token }) },
        };
      }
      if (team.claimed) {
        // Место занято: новый телефон становится дополнительным участником команды.
        const token = randomToken(20);
        const memberName = String(msg.name || '').trim().slice(0, 24) || 'Участник';
        team.members.push({ name: memberName, token, at: Date.now() });
        pushEvent(room, 'join', `${memberName} присоединился к команде ${team.name}`, team.id);
        return {
          room,
          response: { t: 'joined', teamId: team.id, slot, token, member: true, publicRoom: publicRoom(room, { role: 'team', teamId: team.id, token }) },
        };
      }
      const token = team.token || randomToken(20);
      team.token = token;
      team.claimed = true;
      team.name = String(msg.name || team.name).trim().slice(0, 24) || `Команда ${slot + 1}`;
      team.emoji = String(msg.emoji || team.emoji).slice(0, 8) || TEAM_SLOTS[slot].emoji;
      if (room.stage === 'final-themes' && room.finalTurnSlot === null) room.finalTurnSlot = slot;
      pushEvent(room, 'join', `${team.emoji} ${team.name} подключилась`, team.id);
      return {
        room,
        response: { t: 'joined', teamId: team.id, slot, token, publicRoom: publicRoom(room, { role: 'team', teamId: team.id, token }) },
      };
    }
    case 'team:profile': {
      const team = teamOf();
      if (!team) return { room, response: { t: 'error', message: 'Сначала подключитесь' } };
      team.name = String(msg.name || team.name).trim().slice(0, 24) || team.name;
      team.emoji = String(msg.emoji || team.emoji).slice(0, 8) || team.emoji;
      return ok;
    }
    case 'team:buzz': {
      const team = teamOf();
      if (!team) return ok;
      if (room.stage !== 'question' || room.answerVisible) return ok;
      const isFirstBuzz = room.buzzOrder.length === 0;
      if (!room.buzzOrder.includes(team.id)) room.buzzOrder.push(team.id);
      team.buzzAt = Date.now();
      if (isFirstBuzz) {
        const q = questionById(DECKS[room.deckId], room.currentId);
        // Первое нажатие главной кнопки команды раскрывает карточку-модификатор:
        // отдельной кнопки «раскрыть» нет. Автоматические механики включаются
        // вместе с раскрытием.
        if (q?.sourceModifier && !room.modifierRevealed) revealModifierCard(room);
        const modifierOpen = !q?.sourceModifier || room.modifierRevealed;
        const bonus = Math.round(Number(q?.buzzBonus) || 0);
        // «+1000 первому на кнопке» уже мог начислить само раскрытие карточки —
        // второй раз тот же бонус не платим.
        const bonusPaid = room.buzzBonus?.questionId === q?.id && room.buzzBonus?.teamId === team.id;
        if (modifierOpen && bonus > 0 && !bonusPaid) {
          team.score += bonus;
          team.manuallyScored = true;
          room.buzzBonus = { questionId: q.id, teamId: team.id, amount: bonus };
          // Механика «+1000 первому на кнопке» отработана — фиксируем результат.
          if (room.modifier?.kind === 'buzz-bonus' && room.modifier.questionId === q.id) {
            room.modifier.resolved = true;
            room.modifier.result = {
              text: `${team.emoji || ''} ${team.name}: +${bonus} · первый на кнопке`.trim(),
              teamIds: [team.id],
            };
          }
          pushEvent(room, 'score', `${team.name}: +${bonus} · бонус за открытую ячейку`, team.id);
        }
      }
      pushEvent(room, 'buzz', `${team.emoji} ${team.name} жмёт кнопку!`, team.id);
      return ok;
    }
    case 'team:reveal-modifier': {
      const team = teamOf();
      if (!team) return ok;
      if (room.stage !== 'question') return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      if (!q?.sourceModifier) return ok;
      revealModifierCard(room);
      return ok;
    }
    case 'team:modifier': {
      const team = teamOf();
      if (!team) return { room, response: { t: 'error', message: 'Сначала подключитесь' } };
      if (room.stage !== 'question') return ok;
      // Пока карточка закрыта, решение команды не принимается.
      if (!room.modifierRevealed) return { room, response: { t: 'error', message: 'Карточка-модификатор ещё закрыта' } };
      // Решение команды: подкуп соседа, подарок или грабёж.
      const applied = applyTeamModifier(room, team, msg);
      if (applied.error) return { room, response: { t: 'error', message: applied.error } };
      if (applied.text) pushEvent(room, 'modifier', applied.text, applied.teamId ?? null);
      return ok;
    }
    case 'team:answer': {
      const team = teamOf();
      if (!team || (room.stage !== 'question' && room.stage !== 'final-question')) return ok;
      // После показа правильного ответа переписать свой уже нельзя.
      if (room.stage === 'question' && room.answerVisible) return ok;
      team.answer = String(msg.text || '').trim().slice(0, 180);
      return ok;
    }
    case 'team:final-eliminate': {
      const team = teamOf();
      if (!team) return { room, response: { t: 'error', message: 'Сначала подключитесь' } };
      const error = eliminateFinalTheme(room, msg, team, false);
      return error ? { room, response: error } : ok;
    }
    case 'team:bet': {
      const team = teamOf();
      if (!team || room.stage !== 'final-bets') return ok;
      team.bet = Math.min(Math.max(0, Math.round(Number(msg.amount) || 0)), Math.max(0, team.score));
      team.betPlaced = true;
      return ok;
    }
    default:
      return { room, response: { t: 'error', message: 'Неизвестная команда' } };
  }
}
