import zoomer from '../data/decks/zoomer.json' with { type: 'json' };
import classic from '../data/decks/classic.json' with { type: 'json' };
import newyear76 from '../data/decks/newyear76.json' with { type: 'json' };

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
    seq: 0,
    stage: 'lobby', // lobby | board | question | final-themes | final-bets | final-question | final-answer | results
    roundIndex: 0,
    answered: [],
    currentId: null,
    answerVisible: false,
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
  for (const t of room.teams) {
    t.buzzAt = null;
    t.answer = '';
    t.verdict = null;
    t.finalVerdict = null;
    t.bet = 0;
  }
}

/** Public, safe-to-send view of the room (never leaks tokens). */
export function publicRoom(room) {
  return {
    code: room.code,
    deckId: room.deckId,
    stage: room.stage,
    roundIndex: room.roundIndex,
    answered: room.answered,
    currentId: room.currentId,
    answerVisible: room.answerVisible,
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
      if (msg.token && msg.token === room.hostToken) {
        return {
          room,
          response: { t: 'authed', role: 'host', publicRoom: publicRoom(room) },
          authPatch: { role: 'host', token: msg.token, teamId: null, slot: null },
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
      pushEvent(room, 'system', `Выбрана колода: ${DECKS[msg.deckId].title}`);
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
    case 'host:reveal': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question') return ok;
      room.answerVisible = true;
      pushEvent(room, 'reveal', 'Правильный ответ открыт');
      return ok;
    }
    case 'host:verdict': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      if (room.stage !== 'question' || !room.currentId) return ok;
      const team = room.teams.find((t) => t.id === msg.teamId);
      if (!team) return ok;
      const q = questionById(DECKS[room.deckId], room.currentId);
      const next = msg.verdict === 'correct' ? 'correct' : msg.verdict === 'wrong' ? 'wrong' : null;
      const delta = (next === 'correct' ? q.value : next === 'wrong' ? -q.value : 0) -
        (team.verdict === 'correct' ? q.value : team.verdict === 'wrong' ? -q.value : 0);
      team.verdict = next;
      team.score += delta;
      if (next) pushEvent(room, next, `${team.name}: ${next === 'correct' ? '+' : '−'}${q.value}`, team.id);
      return ok;
    }
    case 'host:score': {
      if (!isHost()) return { room, response: { t: 'error', message: 'Нет прав ведущего' } };
      const team = room.teams.find((t) => t.id === msg.teamId);
      const delta = Number(msg.delta);
      if (!team || !Number.isFinite(delta) || delta === 0) return ok;
      team.score += delta;
      pushEvent(room, 'score', `${team.name}: ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, team.id);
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
      if (!room.buzzOrder.includes(team.id)) room.buzzOrder.push(team.id);
      team.buzzAt = Date.now();
      pushEvent(room, 'buzz', `${team.emoji} ${team.name} жмёт кнопку!`, team.id);
      return ok;
    }
    case 'team:answer': {
      const team = teamOf();
      if (!team || (room.stage !== 'question' && room.stage !== 'final-question')) return ok;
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
