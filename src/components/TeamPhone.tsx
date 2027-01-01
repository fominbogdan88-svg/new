import { useEffect, useMemo, useRef, useState } from 'react';
import { Zap, Send, Trophy, Wifi, WifiOff, Check, Edit3 } from 'lucide-react';
import MediaBlock from './MediaBlock';
import MiniBoard from './MiniBoard';
import UpdateButton from './UpdateButton';
import { playTone } from '../lib/sound';
import type { RoomEvent, RoomState } from '../types';
import { rankForScore } from '../utils/ranking';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import { isTeamWithResult, standingsOrder, totalScore } from '../shared/results.mjs';

const EMOJIS = ['🦊', '⚡', '🐼', '🚀', '🔥', '🐸', '👾', '🎧', '💎', '🍕', '🦈', '🐉'];

interface Props {
  roomCodeFromUrl: string | null;
  room: RoomState | null;
  teamId: string | null;
  status: 'connecting' | 'online' | 'offline';
  error: string | null;
  onJoin: (data: { code: string; name: string; emoji: string; slot?: number; password: string }) => void;
  onBuzz: () => void;
  onAnswer: (text: string) => void;
  /** Решение команды по модификатору: подкуп (choice), подарок, грабёж (targetId). */
  onModifier: (payload: Record<string, unknown>) => void;
  onBet: (amount: number) => void;
  onProfile: (name: string, emoji: string) => void;
  onEliminate: (index: number) => void;
}

/** Сосед справа по разсадке за столом — для подсказки в подкупе. */
function rightNeighborLabel(room: RoomState, team: RoomState['teams'][number]): string {
  const order = room.seats && room.seats.length
    ? room.seats
    : [...room.teams].sort((a, b) => a.slot - b.slot).map((item) => item.id);
  const index = order.indexOf(team.id);
  if (index === -1) return '—';
  const neighbor = room.teams.find((item) => item.id === order[(index + 1) % order.length]);
  return neighbor && neighbor.id !== team.id ? `${neighbor.emoji} ${neighbor.name}` : '—';
}

/** Две другие команды, у которых можно забрать 1000. */
function modifierTargets(room: RoomState, team: RoomState['teams'][number]): RoomState['teams'] {
  return room.teams.filter((item) => item.id !== team.id);
}

export default function TeamPhone({
  roomCodeFromUrl, room, teamId, status, error, onJoin, onBuzz, onAnswer, onModifier, onBet, onProfile, onEliminate,
}: Props) {
  const [code, setCode] = useState(roomCodeFromUrl || '');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [emoji, setEmoji] = useState(EMOJIS[Math.floor(Math.random() * EMOJIS.length)]);
  const [slot, setSlot] = useState<number | undefined>(undefined);
  const [answerText, setAnswerText] = useState('');
  const [sentAnswer, setSentAnswer] = useState<string | null>(null);
  const [betValue, setBetValue] = useState(0);
  const [betSent, setBetSent] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [modifierBusy, setModifierBusy] = useState(false);
  const lastSeq = useRef(0);

  const me = room?.teams.find((t) => t.id === teamId && t.claimed) || null;
  const question = room?.stage === 'question' ? room.question : null;
  const finalTheme = room?.final.current || null;
  const finalTurnTeam = room?.final.turnTeamId
    ? room.teams.find((team) => team.id === room.final.turnTeamId) || null
    : null;
  const myFinalTurn = Boolean(room && me && room.final.turnTeamId === me.id);
  // Решение по модификатору принимает команда, открывшая ячейку (первая на кнопке).
  const modifier = room?.modifier && room.modifier.questionId === (room.currentId || '') ? room.modifier : null;
  useEffect(() => { setModifierBusy(false); }, [room?.currentId, modifier?.resolved, room?.stage]);
  const modifierDecider = room?.buzzOrder?.[0] || null;
  const canDecideModifier = Boolean(
    me && modifier && modifier.revealed !== false && modifier.actor === 'team' &&
    !modifier.resolved && !modifierBusy && (!modifierDecider || modifierDecider === me.id),
  );
  const decideModifier = (payload: Record<string, unknown>) => {
    if (modifierBusy) return;
    setModifierBusy(true);
    onModifier(payload);
  };
  const passwordRequired = room?.joinPasswordRequired ?? true;
  const normalizedPassword = password.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  // Sounds / vibration for fresh events
  useEffect(() => {
    if (!room) return;
    const fresh = room.events.filter((e) => e.id > lastSeq.current);
    lastSeq.current = room.seq;
    for (const ev of fresh) {
      if (ev.kind === 'buzz' && ev.teamId === teamId) playTone('buzz');
      if (ev.kind === 'correct' && ev.teamId === teamId) playTone('correct');
      if (ev.kind === 'wrong' && ev.teamId === teamId) playTone('wrong');
    }
  }, [room, teamId]);

  useEffect(() => {
    if (me) { setEditName(me.name); }
  }, [me?.name]);

  useEffect(() => { setAnswerText(me?.answer || ''); }, [me?.answer, room?.currentId, room?.stage]);
  // Новый вопрос — старая отметка «ответ отправлен» больше не актуальна.
  useEffect(() => { setSentAnswer(null); }, [room?.currentId]);
  useEffect(() => { setBetValue(me?.bet || 0); }, [me?.bet, room?.stage]);
  useEffect(() => { if (room?.stage !== 'final-bets') setBetSent(false); }, [room?.stage]);

  const buzzRank = useMemo(() => (me && room ? room.buzzOrder.indexOf(me.id) : -1), [me, room]);
  const displayTeams = useMemo(() => (room ? fixedSlotOrder(room.teams) : []), [room]);
  const ranked = useMemo(() => displayTeams.filter(isTeamWithResult), [displayTeams]);
  // Итоговое табло — по местам: победитель сверху, а не в порядке посадки.
  const standings = useMemo(() => standingsOrder(displayTeams), [displayTeams]);
  const recentEvents: RoomEvent[] = room ? room.events.slice(-5).reverse() : [];

  if (!me || !room) {
    // Занятые места не блокируются: к занятой команде можно присоединиться
    // дополнительным телефоном — участников в команде сколько угодно.
    const taken = room?.teams.filter((t) => t.claimed).map((t) => t.slot) || [];
    const chosenTeam = room && slot !== undefined ? room.teams.find((t) => t.slot === slot) || null : null;
    const chosenTaken = Boolean(chosenTeam?.claimed);
    return (
      <div className="screen">
        <div className="ny-card w-full max-w-md animate-slide-up p-6 sm:p-8">
          <div className="relative text-center mb-6">
            <div className="mb-1 animate-float text-5xl">🎁</div>
            <h1 className="title-gold text-4xl">СВОЯ ИГРА</h1>
            <div className="divider mt-2 whitespace-nowrap text-xs uppercase tracking-[0.2em]">Вход для команды</div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm px-4 py-3 text-center">
              {error}
            </div>
          )}

          <label className="relative block text-[var(--cream)]/60 text-xs uppercase tracking-widest mb-2">Код комнаты</label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder="НАПРИМЕР K7M4P"
            className="relative w-full bg-[var(--surface)] border-2 border-[var(--gold)]/30 rounded-xl px-4 py-3.5 text-center text-[var(--gold)] text-2xl font-black tracking-[0.3em] uppercase focus:outline-none focus:border-[var(--gold)] mb-5"
          />

          {passwordRequired && (
            <>
              <label className="relative block text-[var(--cream)]/60 text-xs uppercase tracking-widest mb-2">Пароль для подключения</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                placeholder="Пароль от ведущего"
                minLength={4}
                maxLength={12}
                className="relative w-full bg-[var(--surface)] border-2 border-[var(--gold)]/30 rounded-xl px-4 py-3 text-center text-[var(--gold)] text-xl font-black tracking-widest uppercase focus:outline-none focus:border-[var(--gold)] mb-5"
              />
              <p className="-mt-3 mb-5 text-xs text-[var(--cream)]/35">Пароль показывает ведущий на экране.</p>
            </>
          )}

          {!chosenTaken && (
            <>
              <label className="relative block text-[var(--cream)]/60 text-xs uppercase tracking-widest mb-2">Выберите аватар</label>
              <div className="relative grid grid-cols-6 gap-2 mb-5">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    onClick={() => setEmoji(e)}
                    className={`aspect-square rounded-xl text-2xl flex items-center justify-center border-2 transition ${
                      emoji === e ? 'bg-[var(--gold)]/20 border-[var(--gold)] scale-110' : 'bg-[var(--surface)]/60 border-transparent hover:border-[var(--gold)]/30'
                    }`}
                  >{e}</button>
                ))}
              </div>
            </>
          )}

          <label className="relative block text-[var(--cream)]/60 text-xs uppercase tracking-widest mb-2">
            {chosenTaken ? 'Ваше имя (в команде)' : 'Название команды'}
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 24))}
            placeholder={chosenTaken ? 'Например: Дима' : 'Например: Аура-фармеры'}
            maxLength={24}
            className="relative w-full bg-[var(--surface)] border border-[var(--gold)]/30 rounded-xl px-4 py-3 text-[var(--cream)] focus:outline-none focus:border-[var(--gold)] mb-3"
          />

          {room && (
            <>
              <label className="relative block text-[var(--cream)]/60 text-xs uppercase tracking-widest mb-2">
                {taken.length === 3 ? 'Все команды заняты — выберите, к какой присоединиться' : 'Место / команда'}
              </label>
              <div className="relative flex gap-2 mb-2">
                {[2, 1, 0].map((s) => {
                  const team = room.teams.find((item) => item.slot === s);
                  const isTaken = Boolean(team?.claimed);
                  const active = (slot ?? -1) === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSlot(s)}
                      className={`flex-1 min-w-0 rounded-xl border px-2 py-2 text-center text-xs font-bold transition ${
                        active
                          ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold)]'
                          : isTaken
                            ? 'bg-[var(--surface)] border-[var(--gold)]/25 text-[var(--cream)]/70'
                            : 'bg-[var(--surface)] border-[var(--gold)]/25 text-[var(--cream)]/70'
                      }`}
                    >
                      <span className="block truncate">
                        {team ? `${team.emoji} ${team.name}` : `Команда ${s + 1}`}
                      </span>
                      <span className={`mt-0.5 block text-[10px] font-normal ${isTaken ? 'text-green-300/80' : 'text-[var(--cream)]/40'}`}>
                        {isTaken ? 'занято · можно присоединиться' : 'свободно'}
                      </span>
                    </button>
                  );
                })}
              </div>
              {chosenTaken && (
                <p className="relative mb-3 text-center text-xs text-[var(--gold-soft)]">
                  Вы присоединитесь к команде «{chosenTeam?.name}» ещё одним телефоном. Участников может быть сколько угодно.
                </p>
              )}
            </>
          )}

          <button
            disabled={code.length < 4 || status !== 'online' || (passwordRequired && normalizedPassword.length < 4)}
            onClick={() => onJoin({ code, name, emoji, slot, password: normalizedPassword })}
            className="btn-gold relative w-full rounded-xl py-4 text-lg font-black"
          >
            {status === 'online' ? '⚡ Подключиться к шоу' : 'Подключаемся...'}
          </button>
          <div className="relative mt-4 flex justify-center">
            <UpdateButton compact />
          </div>
          {!roomCodeFromUrl && (
            <a href={window.location.pathname} className="relative mt-4 block text-center text-sm text-[var(--cream)]/55 hover:text-[var(--gold-soft)]">← На главную</a>
          )}
        </div>
      </div>
    );
  }

  const canBuzz = room.stage === 'question' && !room.answerVisible && buzzRank === -1;
  const buzzLabel = room.stage === 'question'
    ? (buzzRank === -1 ? 'ЖМУ КНОПКУ!' : buzzRank === 0 ? 'Я ПЕРВЫЙ! 🤩' : `Очередь №${buzzRank + 1}`)
    : room.stage === 'results'
      ? 'ИГРА ОКОНЧЕНА'
      : room.stage.startsWith('final')
        ? 'ФИНАЛ'
        : 'ЖДЁМ ВОПРОС';
  const stageHint = room.stage === 'lobby' || room.stage === 'board'
    ? 'Вы в команде — ждём вопрос от ведущего. Как только он откроется, кнопка станет активной.'
    : room.stage === 'results'
      ? 'Игра завершена.'
      : 'Финал — кнопка не используется, ответ вводится ниже.';

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-12 sm:px-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3 rounded-2xl border border-[var(--gold)]/25 bg-[var(--surface)]/85 p-2.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-xl" style={{ borderColor: me.color }}>{me.emoji}</span>
          <div>
            <div className="text-[var(--cream)] font-bold text-base leading-tight truncate max-w-[38vw] sm:max-w-[220px]">{me.name}</div>
            <div className="text-[var(--gold)]/60 text-[11px] tracking-widest font-bold">
              КОД {room.code}
              {(me.memberCount || 1) > 1 && (
                <span className="ml-1 text-[var(--cream)]/40 normal-case tracking-normal">
                  · телефонов: {me.memberCount}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <UpdateButton compact serverVersion={room.gameVersion} />
          <button
            onClick={() => setEditing((v) => !v)}
            className="w-9 h-9 rounded-xl bg-white/5 text-[var(--cream)]/50 flex items-center justify-center"
            aria-label="Изменить имя"
          ><Edit3 className="w-4 h-4" /></button>
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold ${
            status === 'online' ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
          }`}>
            {status === 'online' ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {status === 'online' ? 'НА СВЯЗИ' : 'НЕТ СЕТИ'}
          </div>
        </div>
      </div>

      {editing && (
        <div className="bg-[var(--surface-2)] rounded-2xl p-4 border border-[var(--gold)]/30 mb-3 flex gap-2">
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value.slice(0, 24))}
            className="min-w-0 flex-1 bg-[var(--surface)] border border-[var(--gold)]/30 rounded-xl px-3 py-2 text-[var(--cream)] text-sm"
          />
          <button
            onClick={() => { onProfile(editName, emoji); setEditing(false); }}
            className="px-4 rounded-xl bg-[var(--gold)] text-[var(--surface-2)] font-bold text-sm"
          >OK</button>
        </div>
      )}

      {/* Score */}
      <div className="rounded-2xl bg-gradient-to-r from-[var(--surface-3)]/95 to-[var(--surface)]/95 border border-[var(--gold)]/45 p-4 shadow-xl mb-4 flex items-center justify-between">
        <div>
          <div className="text-[var(--cream)]/45 text-[11px] uppercase tracking-widest">Ваш счёт</div>
          <div className="text-[var(--gold)] text-4xl font-black tabular-nums leading-none mt-1">{totalScore(me)}</div>
        </div>
        <div className="text-right">
          <div className="text-[var(--cream)]/45 text-[11px] uppercase tracking-widest">Место</div>
          <div className="text-[var(--cream)] text-2xl font-black">
            #{rankForScore(ranked, totalScore(me))} <span className="text-sm font-normal opacity-40">из {ranked.length}</span>
          </div>
        </div>
      </div>

      {/* Между вопросами — табло раунда. Во время вопроса оно уступает место самому вопросу,
          а в финале табло раунда уже не нужно: там своё поле тем. */}
      {(room.stage === 'board' || room.stage === 'lobby') && (
        <MiniBoard
          categories={room.board}
          answered={room.answered}
          currentId={room.currentId}
          bonusTeamId={room.buzzBonus?.teamId || null}
          bonusAmount={room.buzzBonus?.amount || 0}
          teams={room.teams}
          myTeamId={me.id}
        />
      )}

      {/* Между вопросами: липкий блок с кнопкой «ЖМУ КНОПКУ», полем ответа и подсказкой.
          Пока идёт ответ на вопрос — на его месте сам вопрос, а после закрытия вопроса
          кнопка и табло возвращаются. */}
      {room.stage !== 'question' && (
        <div className="ny-card sticky top-2 z-20 mb-4 p-4">
          <button
            disabled={!canBuzz}
            onClick={onBuzz}
            className={`relative w-full py-5 rounded-2xl font-black text-xl flex items-center justify-center gap-2 transition-all select-none ${
              canBuzz
                ? 'bg-gradient-to-r from-[#e74c3c] to-[#ff6b4a] text-white shadow-xl shadow-red-600/30 active:scale-95 hover:brightness-110 animate-glow'
                : buzzRank === 0
                  ? 'bg-green-500/20 text-green-300 border border-green-500/40'
                  : 'bg-[var(--surface)] text-[var(--cream)]/30 border border-white/10'
            }`}
          >
            <Zap className="w-6 h-6 fill-current" />
            {buzzLabel}
          </button>
          <p className="mt-3 text-center text-xs leading-relaxed text-[var(--cream)]/45">{stageHint}</p>
        </div>
      )}

      {/* Вопрос вместо табло и вместо блока с кнопкой */}
      {room.stage === 'question' && question && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="flex items-center justify-center gap-2 mb-3">
            <span className="px-3 py-1 rounded-full bg-[var(--gold)]/15 text-[var(--gold)] text-xs font-bold uppercase tracking-wider">
              {question.category}
            </span>
            <span className="relative px-3 py-1 rounded-full bg-[var(--gold)] text-[var(--surface-2)] text-sm font-black">
              {question.value ?? '?'}
              {question.sourceModifier && (
                <span
                  data-source-modifier="true"
                  aria-hidden="true"
                  title="Вопрос с модификатором из исходника"
                  className="absolute -right-2 -top-1 h-2.5 w-2.5 rounded-full border border-[var(--cream)]/80 bg-transparent"
                />
              )}
            </span>
          </div>
          {question.sourceModifier && question.modifierHidden ? (
            <div className="mb-5 text-center">
              <p className="text-[var(--gold-soft)] text-xl sm:text-2xl text-center font-black uppercase tracking-[0.2em] mb-2">
                ❄ Модификатор
              </p>
              <p className="text-[var(--cream)]/60 text-xs text-center">
                Нажми «ЖМУ КНОПКУ!» — и текст модификатора откроется.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[var(--cream)] text-lg sm:text-xl text-center leading-relaxed mb-5">
                {question.question}
              </p>
              <MediaBlock image={question.image} audio={question.audio} images={question.images} audios={question.audios} phone />
            </>
          )}

          {modifier && modifier.revealed !== false && (
            <div
              data-modifier-info
              className="mb-4 rounded-2xl border border-[var(--gold)]/35 bg-[var(--gold)]/10 p-4 text-center"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--gold)]/70">
                Механика модификатора
              </div>
              <div className="mt-1 text-base font-black text-[var(--gold-soft)]">{modifier.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--cream)]/70">{modifier.rule}</p>

              {canDecideModifier && modifier.kind === 'bribe' && (
                <div data-modifier-choice className="mt-3 space-y-2">
                  <p className="text-[11px] uppercase tracking-widest text-[var(--cream)]/55">
                    Дать 1000 баллов соседу справа?
                  </p>
                  <button
                    type="button"
                    onClick={() => decideModifier({ t: 'team:modifier', kind: 'bribe', choice: 'generous' })}
                    className="w-full rounded-xl border border-green-500/40 bg-green-500/15 px-3 py-3 text-sm font-black text-green-200"
                  >
                    Да, дать 1000
                  </button>
                  <button
                    type="button"
                    onClick={() => decideModifier({ t: 'team:modifier', kind: 'bribe', choice: 'greedy' })}
                    className="w-full rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-3 text-sm font-black text-red-200"
                  >
                    Нет, не давать
                  </button>
                  <p className="text-[11px] text-[var(--cream)]/55">
                    Сосед справа — {rightNeighborLabel(room, me)}. Баллы изменим после выбора.
                  </p>
                </div>
              )}

              {canDecideModifier && modifier.kind === 'gift' && (
                <div data-modifier-choice className="mt-3">
                  <button
                    type="button"
                    onClick={() => decideModifier({ t: 'team:modifier', kind: 'gift' })}
                    className="w-full rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/15 px-3 py-3 text-sm font-black text-[var(--gold-soft)]"
                  >
                    Забрать подарок: +1000
                  </button>
                </div>
              )}

              {canDecideModifier && modifier.kind === 'steal' && (
                <div data-modifier-choice className="mt-3 space-y-2">
                  <p className="text-[11px] uppercase tracking-widest text-[var(--cream)]/55">У кого забрать 1000?</p>
                  {modifierTargets(room, me).map((team) => (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => decideModifier({ t: 'team:modifier', kind: 'steal', targetId: team.id })}
                      className="w-full rounded-xl border border-[var(--gold)]/35 bg-white/5 px-3 py-3 text-sm font-black text-[var(--cream)]"
                    >
                      {team.emoji} {team.name} · −1000
                    </button>
                  ))}
                </div>
              )}

              {modifier.actor === 'host' && !modifier.resolved && (
                <p className="mt-2 text-[11px] text-[var(--cream)]/55">Решает ведущий на своём пульте.</p>
              )}

              {modifier.resolved && modifier.result && (
                <div className="mt-2 rounded-lg border border-green-500/35 bg-green-900/20 px-3 py-2 text-xs font-bold text-green-200">
                  ✓ {modifier.result.text}
                </div>
              )}
            </div>
          )}

          {room.answerVisible && (
            <div className="rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/40 p-4 text-center animate-slide-up">
              <div className="text-[var(--gold)]/60 text-xs uppercase tracking-widest mb-1">Правильный ответ</div>
              <div className="text-[var(--gold)] text-xl font-bold">
                {question.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${question.answer}`}
              </div>
              <MediaBlock
                image={question.answerImage}
                audio={question.answerAudio}
                images={question.answerImages}
                audios={question.answerAudios}
                phone
              />
            </div>
          )}

          {/* Кнопка и поле ответа живут внутри вопроса: табло в этот момент на экране нет */}
          {!room.answerVisible && (
            <div className="mt-5">
              <button
                disabled={!canBuzz}
                onClick={onBuzz}
                className={`relative w-full py-5 rounded-2xl font-black text-xl flex items-center justify-center gap-2 transition-all select-none ${
                  canBuzz
                    ? 'bg-gradient-to-r from-[#e74c3c] to-[#ff6b4a] text-white shadow-xl shadow-red-600/30 active:scale-95 hover:brightness-110 animate-glow'
                    : buzzRank === 0
                      ? 'bg-green-500/20 text-green-300 border border-green-500/40'
                      : 'bg-[var(--surface)] text-[var(--cream)]/30 border border-white/10'
                }`}
              >
                <Zap className="w-6 h-6 fill-current" />
                {buzzLabel}
              </button>
              <div className="relative flex gap-2 mt-3">
                <input
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && answerText.trim()) { onAnswer(answerText); setSentAnswer(answerText); } }}
                  placeholder="Написать ответ ведущему..."
                  className="min-w-0 flex-1 bg-[var(--surface)] border border-[var(--gold)]/25 rounded-xl px-3 py-3 text-[var(--cream)] text-sm focus:outline-none focus:border-[var(--gold)] disabled:opacity-40"
                />
                <button
                  disabled={!answerText.trim()}
                  onClick={() => { onAnswer(answerText); setSentAnswer(answerText); }}
                  className="px-4 rounded-xl bg-[var(--gold)]/20 border border-[var(--gold)]/40 text-[var(--gold)] disabled:opacity-30"
                ><Send className="w-4 h-4" /></button>
              </div>
              {(sentAnswer || me.answer) && <div className="text-green-400/80 text-xs mt-2 text-center">✓ Ответ отправлен ведущему</div>}
            </div>
          )}
        </div>
      )}

      {room.stage === 'final-themes' && (
        <div className="ny-card mb-4 animate-slide-up p-4">
          <div className="text-center mb-3">
            <div className="text-[var(--gold)] text-xl font-black uppercase tracking-wider">Финал · отсев тем</div>
            <p className="text-[var(--cream)]/65 text-xs mt-1">
              {myFinalTurn
                ? 'Твой ход — нажми на тему, которую нужно убрать.'
                : finalTurnTeam
                  ? `Сейчас ход команды ${finalTurnTeam.emoji} ${finalTurnTeam.name}.`
                  : 'Ожидаем подключение команды.'}
            </p>
          </div>
          <div data-final-tiles className="grid grid-cols-2 gap-2">
            {room.final.themes.map((theme, poolIndex) => {
              const index = room.final.themeIndices[poolIndex] ?? poolIndex;
              return (
                <button
                  type="button"
                  key={`${index}-${theme}`}
                  disabled={!myFinalTurn}
                  onClick={() => onEliminate(index)}
                  className="theme-tile relative flex min-h-[5.5rem] items-center justify-center rounded-2xl px-2 py-3 text-center text-sm leading-tight sm:text-base disabled:cursor-default"
                >
                  <span className="break-words font-bold">{theme}</span>
                  {myFinalTurn && (
                    <span className="absolute inset-x-2 bottom-1 text-[10px] font-bold uppercase tracking-wider text-[var(--gold)]/80">
                      убрать
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {room.stage === 'final-bets' && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="text-center mb-3">
            <div className="text-[var(--gold)] text-2xl font-black" style={{ fontFamily: "'Playfair Display', serif" }}>
              🎯 ФИНАЛ · СТАВКА
            </div>
            <div className="text-[var(--cream)]/60 text-xs mt-1">Тема: {finalTheme?.theme}</div>
          </div>
          <div className="relative flex flex-wrap gap-2 justify-center mb-4">
            {[0, 0.25, 0.5, 1].map((p) => (
              <button
                key={p}
                onClick={() => setBetValue(Math.round(Math.max(0, me.score) * p))}
                className="px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--gold)]/25 text-[var(--gold)] text-sm font-bold"
              >{p === 0 ? '0' : p === 1 ? 'ВСЁ' : `${p * 100}%`}</button>
            ))}
          </div>
          <input
            type="number"
            min={0}
            max={Math.max(0, me.score)}
            value={betValue}
            onChange={(e) => setBetValue(Math.min(Math.max(0, Number(e.target.value) || 0), Math.max(0, me.score)))}
            className="relative w-full bg-[var(--surface)] border-2 border-[var(--gold)]/40 rounded-xl px-4 py-3 text-center text-[var(--gold)] text-3xl font-black mb-3 focus:outline-none focus:border-[var(--gold)]"
          />
          <button
            onClick={() => { onBet(betValue); setBetSent(true); }}
            className="btn-gold relative w-full rounded-xl py-4 text-lg font-black"
          >
            {betSent && me.bet === betValue ? <span className="inline-flex items-center gap-2"><Check className="w-5 h-5" /> Ставка {me.bet} принята</span> : 'ПОДТВЕРДИТЬ СТАВКУ'}
          </button>
          <p className="text-center text-[var(--cream)]/40 text-xs mt-2">Не больше вашего счёта ({me.score})</p>
        </div>
      )}

      {(room.stage === 'final-question' || room.stage === 'final-answer') && finalTheme && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="text-center text-[var(--gold)] text-xs uppercase tracking-widest mb-2">
            Финал · {finalTheme.theme} · ставка {me.bet}
          </div>
          <p className="text-[var(--cream)] text-lg leading-relaxed text-center mb-4">{finalTheme.question}</p>
          <MediaBlock image={finalTheme.image} audio={finalTheme.audio} images={finalTheme.images} audios={finalTheme.audios} phone />
          {room.stage === 'final-question' ? (
            <div className="relative flex gap-2">
              <input
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && answerText.trim()) onAnswer(answerText); }}
                placeholder="Ваш ответ..."
                className="min-w-0 flex-1 bg-[var(--surface)] border border-[var(--gold)]/25 rounded-xl px-3 py-3 text-[var(--cream)] text-sm"
              />
              <button disabled={!answerText.trim()} onClick={() => onAnswer(answerText)} className="px-4 rounded-xl bg-[var(--gold)]/20 text-[var(--gold)] disabled:opacity-30">
                <Send className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/40 p-4 text-center">
              <div className="text-[var(--gold)]/60 text-xs uppercase tracking-widest mb-1">Правильный ответ</div>
              <div className="text-[var(--gold)] text-lg font-bold">
                {finalTheme.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${finalTheme.answer}`}
              </div>
              <MediaBlock
                image={finalTheme.answerImage}
                audio={finalTheme.answerAudio}
                images={finalTheme.answerImages}
                audios={finalTheme.answerAudios}
                phone
              />
            </div>
          )}
        </div>
      )}

      {room.stage === 'results' && (
        <div className="ny-card mb-4 animate-slide-up p-5 text-center">
          <Trophy className="w-12 h-12 text-[var(--gold)] mx-auto mb-2" />
          <h2 className="text-2xl font-black text-[var(--gold)] mb-3">Игра окончена!</h2>
          {standings.map((t) => (
            <div key={t.id} className={`flex items-center gap-2 rounded-xl p-2.5 mb-1.5 ${t.id === me.id ? 'bg-[var(--gold)]/15 border border-[var(--gold)]/30' : 'bg-[var(--surface)]/50'}`}>
              <span className="text-xl">{isTeamWithResult(t) ? ['🥇', '🥈', '🥉'][rankForScore(ranked, totalScore(t)) - 1] : '—'}</span>
              <span>{t.emoji}</span>
              <span className="flex-1 text-left text-[var(--cream)] text-sm font-semibold truncate">{t.name}</span>
              <span className="text-[var(--gold)] font-bold">{totalScore(t)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Event feed */}
      {recentEvents.length > 0 && (
        <div className="mt-auto pt-3">
          <div className="text-[var(--cream)]/35 text-[10px] uppercase tracking-widest mb-2">Что происходит</div>
          <div className="space-y-1.5">
            {recentEvents.map((ev) => (
              <div key={ev.id} className="text-xs text-[var(--cream)]/60 bg-[var(--surface)]/60 rounded-lg px-3 py-2 border border-white/5 truncate">
                {ev.text}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
