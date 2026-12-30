import zoomer from '../data/decks/zoomer.js';
import MEDIA from '../data/media.js';
import { MODIFIER_MAP, modifiersForRound } from './modifiers.mjs';

// В игре всегда один набор вопросов. Старые id колод остаются только для
// совместимости с сохранёнными комнатами, но выбор колоды больше не существует.
export const DEFAULT_DECK_ID = 'zoomer';
export const DECKS = { zoomer };
export const DECK_LIST = [zoomer];
// All seventeen SIQ final questions participate in the elimination pool.
export const FINAL_POOL_SIZE = 17;
export const TEAM_SLOTS = [
  { color: '#e74c3c', emoji: '🦊' },
  { color: '#3498db', emoji: '⚡' },
  { color: '#2ecc71', emoji: '🐼' },
];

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

/**
 * A room keeps its own board order. Category names stay attached to their
 * questions (in particular the two «Мужчины…» themes), while categories and
 * the cards inside every category are mixed independently in each new room.
 */
function createShuffleState(deck) {
  return {
    categories: deck.rounds.map((round) => shuffleItems(round.categories.map((_, index) => index))),
    questions: deck.rounds.map((round) => round.categories.map((category) =>
      shuffleItems(category.questions.map((_, index) => index)))),
  };
}

const validOrder = (order, length) => Array.isArray(order) && order.length === length &&
  new Set(order).size === length && order.every((index) => Number.isInteger(index) && index >= 0 && index < length);

function ensureShuffleState(room, deck) {
  const state = room.shuffle;
  const valid = state &&
    Array.isArray(state.categories) && state.categories.length === deck.rounds.length &&
    Array.isArray(state.questions) && state.questions.length === deck.rounds.length &&
    deck.rounds.every((round, roundIndex) =>
      validOrder(state.categories[roundIndex], round.categories.length) &&
      Array.isArray(state.questions[roundIndex]) &&
      state.questions[roundIndex].length === round.categories.length &&
      round.categories.every((category, categoryIndex) =>
        validOrder(state.questions[roundIndex][categoryIndex], category.questions.length)));
  if (!valid) room.shuffle = createShuffleState(deck);
}

/**
 * Original indices of the themes taking part in the elimination round.
 * Indices stay stable after a theme is removed, so media attachments and
 * reconnects never point at another question. The active SIQ bank has 17 themes.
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

/**
 * Each modifier occurs exactly once in a room. Other questions stay ordinary.
 * Valid saved assignments are preserved; old repeated assignments are migrated
 * once to this unique-six layout.
 */
function normalizeModifierAssignments(room, deck) {
  const previous = room.modifierAssignments && typeof room.modifierAssignments === 'object'
    ? room.modifierAssignments
    : {};
  // Source modifier instructions, source-empty answers, and media-only cards
  // remain visible as imported cards instead of being hidden by an unrelated
  // app modifier. The two explicitly requested themes also stay fully intact.
  const requiredThemes = new Set(['Мужчины поймут', 'Мужчины не поймут']);
  const preservedQuestions = new Set(deck.rounds.flatMap((round) => round.categories
    .filter((category) => requiredThemes.has(category.name))
    .flatMap((category) => category.questions.map((question) => question.id))));
  const canReplace = (question) =>
    !preservedQuestions.has(question.id) && question.sourceKind !== 'modifier' &&
    Boolean(question.answer) && Boolean(question.question);
  const assignments = {};
  const usedQuestions = new Set();
  const usedModifiers = new Set();

  // Keep one valid occurrence of each modifier, in stable deck order.
  deck.rounds.forEach((round, roundIndex) => {
    const options = modifiersForRound(roundIndex);
    for (const category of round.categories) {
      for (const question of category.questions) {
        if (!canReplace(question)) continue;
        const saved = previous[question.id];
        if (!options.some((modifier) => modifier.id === saved)) continue;
        if (usedModifiers.has(saved) || usedQuestions.has(question.id)) continue;
        assignments[question.id] = saved;
        usedModifiers.add(saved);
        usedQuestions.add(question.id);
      }
    }
  });

  // Fill missing modifiers on random, still-unassigned questions.
  deck.rounds.forEach((round, roundIndex) => {
    const options = modifiersForRound(roundIndex);
    const questions = round.categories.flatMap((category) => category.questions);
    for (const modifier of options) {
      if (usedModifiers.has(modifier.id)) continue;
      const candidates = questions.filter((question) => !usedQuestions.has(question.id) && canReplace(question));
      if (!candidates.length) continue;
      const question = candidates[rand(1)[0] % candidates.length];
      assignments[question.id] = modifier.id;
      usedQuestions.add(question.id);
      usedModifiers.add(modifier.id);
    }
  });
  return assignments;
}

function createModifierAssignments(deck) {
  return normalizeModifierAssignments({ modifierAssignments: {} }, deck);
}

export function createRoom(code = randomToken(5)) {
  const room = {
    code,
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
    modifier: null,
    modifierOnly: false,
    modifierAssignments: createModifierAssignments(DECKS[DEFAULT_DECK_ID]),
    // Legacy events and round-long labels are deliberately kept outside
    // the per-question modifier so closing a question cannot erase them.
    event: null,
    roundModifier: null,
    immunityTeamId: null,
    immunityRound: null,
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
    shuffle: createShuffleState(DECKS[DEFAULT_DECK_ID]),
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
    room.modifier = null;
    room.event = null;
    resetFinalState(room);
    if (room.stage !== 'lobby' && room.stage !== 'results') room.stage = 'board';
  }
  // Saved rooms from the old modifier catalog must not resurrect removed
  // rules. New rooms get these fields lazily as well.
  if (!('event' in room)) room.event = null;
  if (!('roundModifier' in room)) room.roundModifier = null;
  if (!('immunityTeamId' in room)) room.immunityTeamId = null;
  if (!('immunityRound' in room)) room.immunityRound = null;
  ensureShuffleState(room, DECKS[room.deckId]);
  room.modifierAssignments = normalizeModifierAssignments(room, DECKS[room.deckId]);

  const modifierDefinition = room.modifier ? MODIFIER_MAP[room.modifier.id] : null;
  if (room.modifier && (!modifierDefinition || modifierDefinition.event ||
      !modifierDefinition.rounds.includes(room.roundIndex))) {
    room.modifier = null;
  }
  if (room.modifier) {
    // A modifier is a replacement card until the auction explicitly opens
    // its question after the bet. This also migrates old simultaneous cards.
    if (room.modifier.revealed === undefined) {
      room.modifier.revealed = Boolean(room.modifier.teamId || room.modifier.applied);
    }
    if (room.modifier.questionOpen === undefined) room.modifier.questionOpen = false;
    if (room.modifier.id === 'ask_points') {
      const modifier = room.modifier;
      if (!modifier.resolution) modifier.resolution = modifier.applied ? 'awarded' : 'pending';
      if (!('requested' in modifier)) {
        modifier.requested = modifier.requestedAmount !== undefined && modifier.requestedAmount !== null;
      }
      if (!('requestedAmount' in modifier) && modifier.amount !== null &&
          modifier.amount !== undefined && modifier.resolution === 'pending') {
        modifier.requestedAmount = modifier.amount;
        modifier.requested = true;
      }
      if (modifier.resolution === 'pending') modifier.amount = null;
    }
    room.modifierOnly = room.stage === 'question' && !room.modifier.questionOpen;
  } else {
    room.modifierOnly = false;
  }
  if (room.stage !== 'question') room.modifierOnly = false;
  const eventDefinition = room.event ? MODIFIER_MAP[room.event.id] : null;
  // gift/gifts are question presets now, but an already saved event is still
  // allowed to finish instead of being destroyed during migration.
  const legacyGiftEvent = room.event && (room.event.id === 'gift' || room.event.id === 'gifts');
  if (room.event && (!eventDefinition || (!eventDefinition.event && !legacyGiftEvent) ||
      !eventDefinition.rounds.includes(room.roundIndex))) {
    room.event = null;
  }
  if (room.event && room.stage !== 'event') room.stage = 'event';
  if (room.stage === 'event' && !room.event) room.stage = 'board';

  if (room.roundModifier && room.roundModifier.id !== 'immunity') clearRoundModifier(room);
  if (room.immunityRound !== null && room.immunityRound !== undefined && room.immunityRound !== room.roundIndex) {
    clearRoundModifier(room);
  }
  if (room.immunityTeamId && (!room.roundModifier || room.immunityRound !== room.roundIndex)) {
    clearRoundModifier(room);
  }
  if (room.roundModifier && (!room.immunityTeamId || room.immunityRound !== room.roundIndex)) {
    clearRoundModifier(room);
  }
  normalizeFinalState(room, DECKS[room.deckId]);
  return room;
}

function pushEvent(room, kind, text, teamId = null) {
  room.seq += 1;
  room.events.push({ id: room.seq, kind, text, teamId, at: Date.now() });
  if (room.events.length > 25) room.events = room.events.slice(-25);
}

function resetQuestionFlags(room) {
  room.buzzOrder = [];
  room.modifier = null;
  room.modifierOnly = false;
  for (const t of room.teams) {
    t.buzzAt = null;
    t.answer = '';
    t.verdict = null;
    t.finalVerdict = null;
    t.bet = 0;
    t.betPlaced = false;
  }
}

/** Immunity belongs to the round, not to the question being closed. */
function clearRoundModifier(room) {
  room.roundModifier = null;
  room.immunityTeamId = null;
  room.immunityRound = null;
}

function closeEvent(room, announce = true) {
  room.event = null;
  room.currentId = null;
  room.answerVisible = false;
  room.stage = 'board';
  resetQuestionFlags(room);
  if (announce) pushEvent(room, 'modifier', 'Событие закрыто');
}

/** Create the runtime state for a modifier already assigned to a question. */
function makeModifierState(id) {
  const modifier = {
    id,
    applied: false,
    revealed: false,
    questionOpen: false,
    requested: false,
  };
  if (id === 'ask_points') {
    modifier.amount = null;
    modifier.requestedAmount = null;
    modifier.resolution = 'pending';
  }
  if (id === 'auction') {
    modifier.betPlaced = false;
    modifier.amount = null;
  }
  if (id === 'immunity') modifier.roundLong = true;
  return modifier;
}

function applyModifierEvent(room) {
  const event = room.event;
  if (!event) return { t: 'error', message: 'Событие уже закрыто' };

  if (event.id === 'gifts') {
    closeEvent(room);
    return null;
  }

  if (event.id === 'gift') {
    if (!event.applied) return { t: 'error', message: 'Дождитесь первой кнопки команды' };
    closeEvent(room);
  }
  return null;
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

function publicModifier(modifier, admin = false, replacement = false) {
  if (!modifier) return null;
  const definition = MODIFIER_MAP[modifier.id];
  const revealed = replacement ? Boolean(modifier.revealed) : true;
  // Before the first buzzer, the public card is only a notice. The admin
  // still sees the preset so the host can operate the replacement flow.
  const visible = admin || revealed;
  const pendingAuction = modifier.id === 'auction' && !modifier.betPlaced;
  return {
    id: modifier.id,
    name: visible ? definition?.name || modifier.id : 'Модификатор',
    emoji: visible ? definition?.emoji || '🎭' : '🎭',
    description: visible
      ? definition?.description || ''
      : 'Первая команда, нажавшая кнопку, откроет модификатор и применит его эффект.',
    teamId: visible ? modifier.teamId || null : null,
    // A stake is not exposed before the first buzzer chooses it.
    amount: visible && !(pendingAuction && !admin) ? modifier.amount ?? null : null,
    revealed: replacement ? revealed : true,
    questionOpen: visible && Boolean(modifier.questionOpen),
    resolution: visible ? modifier.resolution || null : null,
    requested: visible && Boolean(modifier.requested),
    requestedAmount: visible ? modifier.requestedAmount ?? null : null,
    labelOnly: visible && Boolean(definition?.labelOnly),
    applied: visible && Boolean(modifier.applied),
    betPlaced: visible && Boolean(modifier.betPlaced),
    roundLong: visible && Boolean(modifier.roundLong),
    notice: !visible,
  };
}

function publicGameEvent(event) {
  if (!event) return null;
  const definition = MODIFIER_MAP[event.id];
  return {
    id: event.id,
    name: definition?.name || event.id,
    emoji: definition?.emoji || '🎭',
    description: definition?.description || '',
    questionId: event.questionId || null,
    value: event.value ?? null,
    teamId: event.teamId || null,
    applied: Boolean(event.applied),
    labelOnly: Boolean(event.labelOnly),
  };
}

function activeModifier(room) {
  if (!room.modifier) return null;
  const definition = MODIFIER_MAP[room.modifier.id];
  if (!definition || definition.event || !definition.rounds.includes(room.roundIndex)) return null;
  return room.modifier;
}

function restrictedTeamId(room) {
  const modifier = activeModifier(room);
  return modifier?.id === 'auction' ? modifier.teamId || null : null;
}

function auctionPending(room) {
  const modifier = activeModifier(room);
  return modifier?.id === 'auction' &&
    (!modifier.teamId || !modifier.betPlaced || !Number.isFinite(modifier.amount));
}

/** Reveal and apply the modifier to the first team to press the button. */
function applyFirstBuzzModifier(room, team) {
  const modifier = activeModifier(room);
  // Reveal and targeting happen once, on the first buzzer. In particular an
  // auction remains unapplied until its bet and an ask_points request until
  // the host resolves it.
  if (!modifier || modifier.revealed || modifier.teamId) return;
  modifier.revealed = true;
  modifier.teamId = team.id;

  if (modifier.id === 'immunity') {
    modifier.applied = true;
    modifier.roundLong = true;
    room.roundModifier = {
      id: 'immunity', teamId: team.id, amount: null,
      applied: true, roundLong: true, revealed: true, questionOpen: false,
    };
    room.immunityTeamId = team.id;
    room.immunityRound = room.roundIndex;
    pushEvent(room, 'modifier', `${team.name}: иммунитет до конца раунда`, team.id);
    return;
  }

  if (modifier.id === 'auction') {
    modifier.applied = false;
    modifier.betPlaced = false;
    modifier.amount = null;
    modifier.questionOpen = false;
    pushEvent(room, 'modifier', `${team.name}: аукцион — введите ставку`, team.id);
    return;
  }

  if (modifier.id === 'gift') {
    const award = MODIFIER_MAP.gift.award || 1000;
    modifier.amount = award;
    modifier.applied = true;
    team.score += award;
    pushEvent(room, 'score', `${team.name}: +${award} · подарок`, team.id);
    return;
  }

  if (modifier.id === 'gifts') {
    // This is deliberately only a host announcement. Real gifts are handed
    // out manually; there is no score or verdict effect in the application.
    modifier.applied = true;
    pushEvent(room, 'modifier', `${team.name}: ведущий выдаст подарки участникам`, team.id);
    return;
  }

  if (modifier.id === 'ask_points') {
    modifier.amount = null;
    if (modifier.requestedAmount === undefined) modifier.requestedAmount = null;
    if (!('requested' in modifier)) modifier.requested = modifier.requestedAmount !== null;
    modifier.resolution = 'pending';
    modifier.applied = false;
    modifier.questionOpen = false;
    pushEvent(room, 'modifier', `${team.name}: просит очки у ведущего`, team.id);
    return;
  }

  if (modifier.id === 'plus_minus') {
    const previousScore = team.score;
    team.score = -previousScore;
    modifier.applied = true;
    pushEvent(room, 'score', `${team.name}: счёт изменил знак (${previousScore} → ${team.score})`, team.id);
  }
}

/** Return the score produced by one verdict under the current rules. */
function verdictValue(room, question, team, verdict) {
  if (!verdict || verdict === 'zero') return 0;
  const modifier = activeModifier(room);
  let value = Number(question.value);
  if (!Number.isFinite(value)) value = 0;

  if (modifier?.id === 'auction') {
    if (!modifier.questionOpen || modifier.teamId !== team.id ||
        !modifier.betPlaced || !Number.isFinite(modifier.amount)) return null;
    value = Math.round(modifier.amount);
  }

  if (verdict === 'correct') return value;
  if (room.immunityTeamId === team.id && room.immunityRound === room.roundIndex) return 0;
  if (modifier?.id === 'immunity' && modifier.teamId === team.id) return 0;
  return -value;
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
    ? room.teams.find((t) => t.id === viewer.teamId && t.token && t.token === viewer.token) || null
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

  const currentModifier = activeModifier(room);
  const currentAuction = currentModifier?.id === 'auction' ? currentModifier : null;
  const currentAuctionPending = auctionPending(room);
  const boardQuestion = (q) => {
    const hidden = !admin && currentAuction && q.id === room.currentId && currentAuctionPending;
    const shownValue = !admin && currentAuction && q.id === room.currentId && currentAuction.betPlaced
      ? currentAuction.amount
      : q.value;
    // The host sees preset markers on both the admin panel and the host's
    // common-screen board. Ordinary screen viewers and team phones do not get
    // this private information.
    const assigned = isHost ? MODIFIER_MAP[room.modifierAssignments?.[q.id]] : null;
    return {
      id: q.id,
      value: hidden ? null : shownValue,
      modifier: assigned ? { id: assigned.id, name: assigned.name, emoji: assigned.emoji } : null,
    };
  };

  let question = null;
  if (insider && room.stage === 'question') {
    const q = questionById(deck, room.currentId);
    if (q) {
      if (room.modifierOnly) {
        // A modifier replaces the question card. Do not leak the ordinary
        // question, answer, category, value, image, or audio before auction play.
        question = {
          id: q.id,
          category: '',
          value: null,
          valueHidden: false,
          question: '',
          answer: null,
          image: null,
          audio: null,
          modifierOnly: true,
        };
      } else {
        const hidden = !admin && Boolean(currentAuction && currentAuctionPending);
        const shownValue = currentAuction?.betPlaced ? currentAuction.amount : q.value;
        question = {
          id: q.id,
          category: round.categories.find((c) => c.questions.some((x) => x.id === q.id))?.name || '',
          value: hidden ? null : shownValue,
          valueHidden: hidden,
          question: q.question,
          answer: admin || room.answerVisible ? q.answer : null,
          answerMissing: Boolean((admin || room.answerVisible) && !q.answer),
          modifierOnly: false,
          ...mediaFor(room, q.id, q, admin || room.answerVisible),
        };
      }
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
    ? (room.shuffle?.categories?.[room.roundIndex] || round.categories.map((_, index) => index))
      .map((categoryIndex) => {
        const category = round.categories[categoryIndex];
        if (!category) return null;
        const order = room.shuffle?.questions?.[room.roundIndex]?.[categoryIndex] ||
          category.questions.map((_, index) => index);
        return {
          id: `r${room.roundIndex}c${categoryIndex}`,
          name: category.name,
          questions: order.map((questionIndex) => category.questions[questionIndex]).filter(Boolean).map(boardQuestion),
        };
      })
      .filter(Boolean)
    : [];

  return {
    code: room.code,
    deckId: room.deckId,
    deckTitle: deck.title,
    // Пароль команд показывают только ведущий и общий экран.
    joinPassword: isHost || viewer?.role === 'screen' ? room.joinPassword : null,
    roundCount: deck.rounds.length,
    // Password entry is mandatory even for rooms saved before this feature.
    joinPasswordRequired: true,
    adminPasswordRequired: true,
    stage: room.stage,
    roundIndex: room.roundIndex,
    answered: room.answered,
    currentId: room.currentId,
    answerVisible: room.answerVisible,
    modifierOnly: Boolean(room.modifierOnly),
    audioNonce: room.audioNonce || 0,
    modifier: publicModifier(room.modifier, admin, true),
    event: publicGameEvent(room.event),
    roundModifier: publicModifier(room.roundModifier, admin),
    immunityTeamId: room.immunityTeamId || null,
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
    mediaList: admin && !room.modifierOnly ? mediaList(room, deck) : null,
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
        buzzAt: t.buzzAt,
        answer: admin || mine ? t.answer : '',
        bet: admin || mine || room.stage === 'results' ? t.bet : 0,
        betPlaced: Boolean(t.betPlaced),
        verdict: t.verdict,
        finalVerdict: t.finalVerdict,
      };
    }),
    buzzOrder: room.buzzOrder,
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
  const ok = { room, response: null };
  const isHost = () => auth?.role === 'host' && auth.token === room.hostToken;
  const teamOf = () => {
    if (auth?.role !== 'team' || !auth.token) return null;
    return room.teams.find((t) => t.id === auth.teamId && t.token === auth.token) || null;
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
      const team = !wantsScreen && room.teams.find((t) => t.token && t.token === msg.token);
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
      room.modifier = null;
      room.event = null;
      clearRoundModifier(room);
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
      room.event = null;
      clearRoundModifier(room);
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
      const assignedDefinition = MODIFIER_MAP[room.modifierAssignments?.[q.id]];
      room.currentId = q.id;
      room.answerVisible = false;
      room.stage = 'question';
      resetQuestionFlags(room);
      // The assignment was fixed when the room was created. Opening the
      // question only activates it; the host cannot replace it manually.
      const hasAssignedModifier = Boolean(assignedDefinition && assignedDefinition.rounds.includes(room.roundIndex));
      room.modifierOnly = hasAssignedModifier;
      if (hasAssignedModifier) room.modifier = makeModifierState(assignedDefinition.id);
      pushEvent(room, 'question', hasAssignedModifier ? 'Модификатор замещает вопрос' : `Вопрос ${q.value}`);
      return ok;
    }
    case 'host:modifier': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      return {
        room,
        response: { t: 'error', message: 'Модификаторы закрепляются автоматически при создании комнаты' },
      };
    }
    case 'host:ask-points': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || room.modifier?.id !== 'ask_points' || !room.modifierOnly) return ok;
      const modifier = room.modifier;
      if (modifier.resolution && modifier.resolution !== 'pending') return ok;
      const requestedDecision = msg.decision;
      const decision = requestedDecision === 'transfer' ? 'award'
        : requestedDecision === 'decline' ? 'none' : requestedDecision;
      if (decision !== 'award' && decision !== 'none') {
        return { room, response: { t: 'error', message: 'Выберите «перевести» или «отклонить»' } };
      }
      const team = modifier.teamId ? room.teams.find((item) => item.id === modifier.teamId) : null;
      if (!team || !modifier.revealed) {
        return { room, response: { t: 'error', message: 'Сначала команда должна нажать кнопку' } };
      }
      if (msg.teamId && msg.teamId !== modifier.teamId) {
        return { room, response: { t: 'error', message: 'Перевод принадлежит другой команде' } };
      }
      if (decision === 'award') {
        // The host, not the player, chooses the transferred amount. There is
        // intentionally no nominal or player-request cap on this amount.
        if (msg.amount === undefined || msg.amount === null || msg.amount === '') {
          return { room, response: { t: 'error', message: 'Введите целую сумму очков' } };
        }
        const amount = Math.round(Number(msg.amount));
        if (!Number.isFinite(amount) || !Number.isSafeInteger(amount)) {
          return { room, response: { t: 'error', message: 'Введите целую сумму очков' } };
        }
        modifier.amount = amount;
        modifier.applied = true;
        modifier.resolution = 'awarded';
        team.score += amount;
        pushEvent(room, 'score', `${team.name}: ${amount >= 0 ? '+' : '−'}${Math.abs(amount)} · перевод от ведущего`, team.id);
      } else {
        modifier.amount = 0;
        modifier.applied = true;
        modifier.resolution = 'none';
        pushEvent(room, 'modifier', `${team.name}: перевод очков отклонён`, team.id);
      }
      return ok;
    }
    case 'host:event-apply': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'event') return ok;
      const error = applyModifierEvent(room);
      return error ? { room, response: error } : ok;
    }
    case 'host:close-event': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'event') return ok;
      closeEvent(room);
      return ok;
    }
    case 'host:reveal': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
      if (room.modifierOnly) {
        return { room, response: { t: 'error', message: 'У модификатора нет обычного ответа на вопрос' } };
      }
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
      if (room.modifierOnly) {
        return { room, response: { t: 'error', message: 'Модификатор замещает вопрос; обычный вердикт недоступен' } };
      }
      const team = room.teams.find((t) => t.id === msg.teamId);
      if (!team) return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      if (!q) return ok;
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
      if (activeModifier(room)?.id === 'auction' && auctionPending(room)) {
        return { room, response: { t: 'error', message: 'Сначала первая команда должна назначить ставку аукциона' } };
      }
      const next = msg.verdict === 'correct' ? 'correct'
        : msg.verdict === 'wrong' ? 'wrong'
          : msg.verdict === 'zero' ? 'zero' : null;
      const previousValue = verdictValue(room, q, team, team.verdict);
      const nextValue = verdictValue(room, q, team, next);
      if (previousValue === null || nextValue === null) {
        return { room, response: { t: 'error', message: 'Невозможно оценить ответ до назначения ставки' } };
      }
      const delta = nextValue - previousValue;
      team.verdict = next;
      team.score += delta;
      if (next && nextValue !== 0) {
        pushEvent(room, next, `${team.name}: ${nextValue > 0 ? '+' : '−'}${Math.abs(nextValue)}`, team.id);
      } else if (next === 'zero') {
        pushEvent(room, 'score', `${team.name}: 0 · вердикт ноль`, team.id);
      } else if (next) {
        pushEvent(room, 'modifier', `${team.name}: модификатор не изменил счёт`, team.id);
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
      if (room.stage === 'event') {
        closeEvent(room);
        return ok;
      }
      if (room.stage !== 'question' || !room.currentId) return ok;
      if (!room.answered.includes(room.currentId)) room.answered.push(room.currentId);
      room.currentId = null;
      room.answerVisible = false;
      room.stage = 'board';
      resetQuestionFlags(room);
      return ok;
    }
    case 'host:next-round': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'board') return ok;
      const deck = DECKS[room.deckId];
      room.event = null;
      clearRoundModifier(room);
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
      room.event = null;
      clearRoundModifier(room);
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
      let slot = Number.isInteger(msg.slot) ? msg.slot : room.teams.findIndex((t) => !t.claimed);
      if (slot < 0 || slot > 2) slot = room.teams.findIndex((t) => !t.claimed);
      if (slot < 0) return { room, response: { t: 'error', message: 'Все 3 места заняты' } };
      const team = room.teams[slot];
      if (team.claimed && team.token !== auth?.token) {
        return { room, response: { t: 'error', message: 'Это место уже занято, выберите другое' } };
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

      // Legacy gift events remain readable for saved rooms. New gift
      // modifiers use the question flow below instead of opening an event.
      if (room.stage === 'event') {
        const event = room.event;
        if (!event || event.id !== 'gift' || event.applied || room.buzzOrder.includes(team.id)) return ok;
        const isFirstBuzz = room.buzzOrder.length === 0;
        room.buzzOrder.push(team.id);
        team.buzzAt = Date.now();
        if (isFirstBuzz) {
          const award = Number.isFinite(event.value) ? event.value : 0;
          event.teamId = team.id;
          event.applied = true;
          team.score += award;
          pushEvent(room, 'score', `${team.name}: +${award} · подарок`, team.id);
        }
        pushEvent(room, 'buzz', `${team.emoji} ${team.name} жмёт кнопку!`, team.id);
        return ok;
      }

      if (room.stage !== 'question' || room.answerVisible) return ok;
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
      const isFirstBuzz = room.buzzOrder.length === 0;
      if (!room.buzzOrder.includes(team.id)) room.buzzOrder.push(team.id);
      team.buzzAt = Date.now();
      if (isFirstBuzz) applyFirstBuzzModifier(room, team);
      pushEvent(room, 'buzz', `${team.emoji} ${team.name} жмёт кнопку!`, team.id);
      return ok;
    }
    case 'team:ask-points':
    case 'team:request-points': {
      const team = teamOf();
      if (!team) return ok;
      const modifier = activeModifier(room);
      if (room.stage !== 'question' || !room.modifierOnly || modifier?.id !== 'ask_points' ||
          !modifier.revealed || modifier.teamId !== team.id) {
        return { room, response: { t: 'error', message: 'Сначала нажмите кнопку и станьте первой командой' } };
      }
      if (modifier.resolution !== 'pending') return ok;
      // A request does not choose the transfer. The host may enter a different
      // amount in the admin menu; an optional player amount is kept as context.
      if (msg.amount !== undefined && msg.amount !== null && msg.amount !== '') {
        const amount = Math.round(Number(msg.amount));
        if (!Number.isFinite(amount) || !Number.isSafeInteger(amount) || amount === 0) {
          return { room, response: { t: 'error', message: 'Укажите ненулевую целую сумму' } };
        }
        modifier.requestedAmount = amount;
      } else {
        modifier.requestedAmount = null;
      }
      modifier.requested = true;
      pushEvent(room, 'modifier', modifier.requestedAmount === null
        ? `${team.name}: просит очки у ведущего`
        : `${team.name}: просит ${modifier.requestedAmount > 0 ? '+' : '−'}${Math.abs(modifier.requestedAmount)} очков (решение за ведущим)`, team.id);
      return ok;
    }
    case 'team:answer': {
      const team = teamOf();
      if (!team || (room.stage !== 'question' && room.stage !== 'final-question')) return ok;
      if (room.stage === 'question' && room.modifierOnly) return ok;
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
      const modifier = activeModifier(room);
      if (room.stage === 'question' && modifier?.id === 'auction' &&
          (modifier.teamId !== team.id || !modifier.betPlaced)) return ok;
      // После показа правильного ответа переписать свой уже нельзя.
      if (room.stage === 'question' && room.answerVisible) return ok;
      team.answer = String(msg.text || '').trim().slice(0, 180);
      return ok;
    }
    case 'team:final-eliminate':
    case 'team:eliminate': {
      const team = teamOf();
      if (!team) return { room, response: { t: 'error', message: 'Сначала подключитесь' } };
      const error = eliminateFinalTheme(room, msg, team, false);
      return error ? { room, response: error } : ok;
    }
    case 'team:bet':
    case 'team:auction-bet': {
      const team = teamOf();
      if (!team) return ok;
      if (room.stage === 'question') {
        const modifier = activeModifier(room);
        if (modifier?.id !== 'auction' || modifier.teamId !== team.id || room.answerVisible) return ok;
        if (!room.modifierOnly || !modifier.revealed) {
          return { room, response: { t: 'error', message: 'Сначала первая команда должна нажать кнопку' } };
        }
        if (modifier.questionOpen || modifier.betPlaced) {
          return { room, response: { t: 'error', message: 'Ставка аукциона уже зафиксирована' } };
        }
        if (room.teams.some((item) => item.verdict)) {
          return { room, response: { t: 'error', message: 'Ставку нельзя менять после вердикта' } };
        }
        const amount = Math.round(Number(msg.amount));
        if (!Number.isFinite(amount) || !Number.isSafeInteger(amount) || amount <= 0) {
          return { room, response: { t: 'error', message: 'Ставка аукциона должна быть положительным целым числом' } };
        }
        if (amount > team.score) {
          return { room, response: { t: 'error', message: `Ставка не может превышать текущий счёт команды (${team.score})` } };
        }
        modifier.amount = amount;
        modifier.betPlaced = true;
        modifier.applied = true;
        modifier.questionOpen = true;
        room.modifierOnly = false;
        team.bet = amount;
        team.betPlaced = true;
        pushEvent(room, 'question', `${team.name}: ставка аукциона ${amount} · вопрос открыт`, team.id);
        return ok;
      }
      if (room.stage !== 'final-bets') return ok;
      team.bet = Math.min(Math.max(0, Math.round(Number(msg.amount) || 0)), Math.max(0, team.score));
      team.betPlaced = true;
      return ok;
    }
    default:
      return { room, response: { t: 'error', message: 'Неизвестная команда' } };
  }
}
