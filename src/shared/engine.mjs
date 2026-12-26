import zoomer from '../data/decks/zoomer.js';
import MEDIA from '../data/media.js';
import { MODIFIER_MAP } from './modifiers.mjs';

// В игре всегда один набор вопросов. Старые id колод остаются только для
// совместимости с сохранёнными комнатами, но выбор колоды больше не существует.
export const DEFAULT_DECK_ID = 'zoomer';
export const DECKS = { zoomer };
export const DECK_LIST = [zoomer];
export const FINAL_POOL_SIZE = 16;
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

/**
 * Original indices of the themes taking part in the elimination round.
 * The deck can contain a larger question bank (21 New Year questions), while
 * every game starts with exactly 16 themes. Indices stay stable after a theme
 * is removed, so media attachments and reconnects never point at another question.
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
  return {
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
  };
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
    resetFinalState(room);
    if (room.stage !== 'lobby' && room.stage !== 'results') room.stage = 'board';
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
  for (const t of room.teams) {
    t.buzzAt = null;
    t.answer = '';
    t.verdict = null;
    t.finalVerdict = null;
    t.bet = 0;
    t.betPlaced = false;
  }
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

  // A manually restored/old final-themes room gets a fresh 16-theme pool.
  if (room.stage === 'final-themes') room.finalThemeIndex = null;
  if (room.stage === 'final-themes' && room.finalThemeOrder.length === 0 && room.finalEliminated.length === 0) {
    room.finalThemeOrder = finalPoolIndices(deck);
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

function publicModifier(modifier) {
  if (!modifier) return null;
  const definition = MODIFIER_MAP[modifier.id];
  return {
    id: modifier.id,
    name: definition?.name || modifier.id,
    emoji: definition?.emoji || '🎭',
    description: definition?.description || '',
    teamId: modifier.teamId || null,
    teamId2: modifier.teamId2 || null,
    amount: modifier.amount ?? null,
    applied: Boolean(modifier.applied),
  };
}

function activeModifier(room) {
  return room.modifier && MODIFIER_MAP[room.modifier.id] ? room.modifier : null;
}

function restrictedTeamId(room) {
  const modifier = activeModifier(room);
  if (!modifier) return null;
  return modifier.id === 'cat_in_bag' || modifier.id === 'auction' ? modifier.teamId || null : null;
}

/** Return the score produced by one verdict under the current modifier. */
function verdictValue(room, question, team, verdict) {
  if (!verdict || verdict === 'zero') return 0;
  const modifier = activeModifier(room);
  const auctionValue = modifier?.id === 'auction' && modifier.teamId === team.id && Number.isFinite(modifier.amount)
    ? Math.max(1, Math.round(modifier.amount))
    : question.value;
  if (verdict === 'correct') return modifier?.id === 'double' ? auctionValue * 2 : auctionValue;
  if (modifier?.id === 'risk_free') return 0;
  if (modifier?.id === 'immunity' && modifier.teamId === team.id) return 0;
  return -auctionValue;
}

const finalKey = (deckId, index) => `final-${deckId}-${index}`;

function mediaFor(room, key, source) {
  const own = room.media?.[key] || {};
  return {
    image: own.image || MEDIA[key]?.image || source?.image || null,
    audio: own.audio || MEDIA[key]?.audio || source?.audio || null,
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

  let question = null;
  if (insider && room.stage === 'question') {
    const q = questionById(deck, room.currentId);
    if (q) {
      question = {
        id: q.id,
        category: round.categories.find((c) => c.questions.some((x) => x.id === q.id))?.name || '',
        value: q.value,
        question: q.question,
        answer: admin || room.answerVisible ? q.answer : null,
        ...mediaFor(room, q.id, q),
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
      ...(shown ? mediaFor(room, finalKey(room.deckId, selectedFinalIndex), theme) : { image: null, audio: null }),
    };
  }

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
    audioNonce: room.audioNonce || 0,
    modifier: publicModifier(room.modifier),
    finalThemeIndex: selectedFinalIndex,
    board: insider && round
      ? round.categories.map((c) => ({ name: c.name, questions: c.questions.map((q) => ({ id: q.id, value: q.value })) }))
      : [],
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
      room.currentId = q.id;
      room.answerVisible = false;
      room.stage = 'question';
      resetQuestionFlags(room);
      pushEvent(room, 'question', `Вопрос ${q.value}`);
      return ok;
    }
    case 'host:modifier': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || !room.currentId) return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      if (!q) return ok;
      if (room.buzzOrder.length > 0 || room.teams.some((t) => t.verdict)) {
        return { room, response: { t: 'error', message: 'Модификатор нужно выбрать до нажатия кнопок и вердиктов' } };
      }
      if (room.modifier?.applied) {
        return { room, response: { t: 'error', message: 'Мгновенный модификатор уже применён' } };
      }
      const id = String(msg.id || 'none');
      if (id === 'none') {
        room.modifier = null;
        pushEvent(room, 'modifier', 'Модификатор отключён');
        return ok;
      }
      const definition = MODIFIER_MAP[id];
      if (!definition || !definition.rounds.includes(room.roundIndex)) {
        return { room, response: { t: 'error', message: 'Этот модификатор недоступен в текущем раунде' } };
      }
      const teamId = msg.teamId ? String(msg.teamId) : null;
      const teamId2 = msg.teamId2 ? String(msg.teamId2) : null;
      const team = teamId ? room.teams.find((t) => t.id === teamId) : null;
      const team2 = teamId2 ? room.teams.find((t) => t.id === teamId2) : null;
      if (definition.target !== 'none' && !team) {
        return { room, response: { t: 'error', message: 'Выберите команду для модификатора' } };
      }
      if (definition.target === 'teams' && (!team2 || team2.id === team.id)) {
        return { room, response: { t: 'error', message: 'Для обмена нужны две разные команды' } };
      }
      let amount = null;
      if (id === 'auction') {
        amount = msg.amount === undefined ? q.value : Math.round(Number(msg.amount));
        if (!Number.isFinite(amount) || amount <= 0) {
          return { room, response: { t: 'error', message: 'Ставка аукциона должна быть положительным числом' } };
        }
        amount = Math.min(amount, 1000000);
      }
      if (id === 'ask_points') {
        amount = Math.round(Number(msg.amount));
        if (!Number.isFinite(amount) || amount === 0) {
          return { room, response: { t: 'error', message: 'Введите ненулевую сумму очков' } };
        }
      }
      const modifier = { id, applied: definition.instant };
      if (team) modifier.teamId = team.id;
      if (team2) modifier.teamId2 = team2.id;
      if (amount !== null) modifier.amount = amount;
      room.modifier = modifier;

      if (id === 'gift') {
        team.score += q.value;
        pushEvent(room, 'score', `${team.name}: +${q.value} · подарок`, team.id);
      }
      if (id === 'ask_points') {
        team.score += amount;
        pushEvent(room, 'score', `${team.name}: ${amount > 0 ? '+' : '−'}${Math.abs(amount)} · по просьбе`, team.id);
      }
      if (id === 'plus_minus') {
        team.score = -team.score;
        pushEvent(room, 'score', `${team.name}: счёт изменил знак (${team.score})`, team.id);
      }
      if (id === 'swap_scores') {
        const previousScore = team.score;
        team.score = team2.score;
        team2.score = previousScore;
        pushEvent(room, 'score', `${team.name} ↔ ${team2.name}: обмен счётом`, team.id);
      }
      pushEvent(room, 'modifier', `${definition.emoji} ${definition.name}: ${definition.description}`);
      return ok;
    }
    case 'host:reveal': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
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
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
      const next = msg.verdict === 'correct' ? 'correct'
        : msg.verdict === 'wrong' ? 'wrong'
          : msg.verdict === 'zero' ? 'zero' : null;
      const previousValue = verdictValue(room, q, team, team.verdict);
      const nextValue = verdictValue(room, q, team, next);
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
      if (room.roundIndex >= deck.rounds.length - 1) {
        const pool = finalPoolIndices(deck);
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
      if (!team || room.stage !== 'question' || room.answerVisible) return ok;
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
      const isFirstBuzz = room.buzzOrder.length === 0;
      if (!room.buzzOrder.includes(team.id)) room.buzzOrder.push(team.id);
      team.buzzAt = Date.now();
      if (isFirstBuzz && activeModifier(room)?.id === 'speed_bonus') {
        team.score += 100;
        pushEvent(room, 'score', `${team.name}: +100 · бонус за скорость`, team.id);
      }
      pushEvent(room, 'buzz', `${team.emoji} ${team.name} жмёт кнопку!`, team.id);
      return ok;
    }
    case 'team:answer': {
      const team = teamOf();
      if (!team || (room.stage !== 'question' && room.stage !== 'final-question')) return ok;
      const restricted = restrictedTeamId(room);
      if (restricted && team.id !== restricted) return ok;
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
