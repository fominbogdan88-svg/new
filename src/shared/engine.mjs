import zoomer from '../data/decks/zoomer.js';
import classic from '../data/decks/classic.js';
import newyear76 from '../data/decks/newyear76.js';
import { MODIFIER_MAP } from './modifiers.mjs';

export const DECKS = { zoomer, classic, newyear76 };
export const DECK_LIST = [zoomer, classic, newyear76];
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

const normalizePassword = (value) =>
  String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

export const allQuestions = (deck) => deck.rounds.flatMap((r) => r.categories.flatMap((c) => c.questions));
export const questionById = (deck, id) => allQuestions(deck).find((q) => q.id === id) || null;
export const roundOfQuestion = (deck, id) =>
  deck.rounds.findIndex((r) => r.categories.some((c) => c.questions.some((q) => q.id === id)));

export function createRoom(code = randomToken(5), deckId = 'zoomer') {
  if (!DECKS[deckId]) deckId = 'zoomer';
  return {
    code,
    deckId,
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
    teams: TEAM_SLOTS.map((s, i) => ({
      id: `t${i + 1}`,
      slot: i,
      name: `Команда ${i + 1}`,
      emoji: s.emoji,
      color: s.color,
      score: 0,
      claimed: false,
      token: null,
      connected: false,
      buzzAt: null,
      answer: '',
      bet: 0,
      verdict: null,
      finalVerdict: null,
    })),
    buzzOrder: [],
    events: [],
  };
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
  }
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

/** Public, safe-to-send view of the room (never leaks tokens). */
export function publicRoom(room) {
  return {
    code: room.code,
    deckId: room.deckId,
    // Password entry is mandatory even for rooms saved before this feature.
    joinPasswordRequired: true,
    adminPasswordRequired: true,
    stage: room.stage,
    roundIndex: room.roundIndex,
    answered: room.answered,
    currentId: room.currentId,
    answerVisible: room.answerVisible,
    modifier: publicModifier(room.modifier),
    finalThemeIndex: room.finalThemeIndex,
    teams: room.teams.map((t) => ({
      id: t.id,
      slot: t.slot,
      name: t.name,
      emoji: t.emoji,
      color: t.color,
      score: t.score,
      claimed: t.claimed,
      connected: t.connected,
      buzzAt: t.buzzAt,
      answer: t.answer,
      bet: t.bet,
      verdict: t.verdict,
      finalVerdict: t.finalVerdict,
    })),
    buzzOrder: room.buzzOrder,
    events: room.events,
    seq: room.seq,
  };
}

/**
 * Pure-ish mutation entry point shared by Node server and Cloudflare Durable Object.
 * Returns { room, response, broadcasts } where `response` goes only to the caller.
 */
export function handleAction(room, msg, auth = null, connectedSlots = null) {
  if (!room) return { room: null, response: { t: 'error', message: 'Комната не найдена' } };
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
      if (isHostToken || isAdminPassword) {
        return {
          room,
          response: {
            t: 'authed', role: 'host', publicRoom: publicRoom(room),
            token: room.hostToken, access: accessFor(room),
          },
          authPatch: { role: 'host', token: room.hostToken, teamId: null, slot: null },
        };
      }
      const team = room.teams.find((t) => t.token && t.token === msg.token);
      if (team) {
        return {
          room,
          response: { t: 'authed', role: 'team', teamId: team.id, slot: team.slot, publicRoom: publicRoom(room) },
          authPatch: { role: 'team', token: team.token, teamId: team.id, slot: team.slot },
        };
      }
      return { room, response: { t: 'error', message: 'Сессия не найдена' } };
    }
    case 'host:set-deck': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (!DECKS[msg.deckId]) return { room, response: { t: 'error', message: 'Неизвестная колода' } };
      room.deckId = msg.deckId;
      room.answered = [];
      room.roundIndex = 0;
      room.stage = 'lobby';
      room.modifier = null;
      pushEvent(room, 'system', `Выбрана колода: ${DECKS[msg.deckId].title}`);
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
      room.stage = 'board';
      room.roundIndex = 0;
      room.answered = [];
      room.currentId = null;
      room.answerVisible = false;
      room.finalThemeIndex = null;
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
      const deck = DECKS[room.deckId];
      if (room.roundIndex >= deck.rounds.length - 1) {
        room.stage = 'final-themes';
        room.finalThemeIndex = deck.final.themes.length === 1 ? 0 : null;
        if (room.finalThemeIndex !== null) room.stage = 'final-bets';
        resetQuestionFlags(room);
        pushEvent(room, 'final', 'Финал! Команды делают ставки');
      } else {
        room.roundIndex += 1;
        room.stage = 'board';
        resetQuestionFlags(room);
        pushEvent(room, 'round', `Раунд ${room.roundIndex + 1}`);
      }
      return ok;
    }
    case 'host:final-theme': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const deck = DECKS[room.deckId];
      const idx = Number(msg.index);
      if (room.stage !== 'final-themes' || idx < 0 || idx >= deck.final.themes.length) return ok;
      room.finalThemeIndex = idx;
      room.stage = 'final-bets';
      resetQuestionFlags(room);
      pushEvent(room, 'final', `Тема финала: ${deck.final.themes[idx].theme}`);
      return ok;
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
      if (room.stage !== 'final-question') return ok;
      room.stage = 'final-answer';
      room.answerVisible = true;
      pushEvent(room, 'reveal', 'Ответ финала открыт');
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
      room.finalThemeIndex = null;
      for (const t of room.teams) t.score = 0;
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
      pushEvent(room, 'join', `${team.emoji} ${team.name} подключилась`, team.id);
      return {
        room,
        response: { t: 'joined', teamId: team.id, slot, token, publicRoom: publicRoom(room) },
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
      team.answer = String(msg.text || '').trim().slice(0, 180);
      return ok;
    }
    case 'team:bet': {
      const team = teamOf();
      if (!team || room.stage !== 'final-bets') return ok;
      team.bet = Math.min(Math.max(0, Math.round(Number(msg.amount) || 0)), Math.max(0, team.score));
      return ok;
    }
    default:
      return { room, response: { t: 'error', message: 'Неизвестная команда' } };
  }
}
