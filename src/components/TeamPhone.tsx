import { useEffect, useMemo, useRef, useState } from 'react';
import { Zap, Send, Trophy, Wifi, WifiOff, Check, Edit3 } from 'lucide-react';
import MediaBlock from './MediaBlock';
import { playTone } from '../lib/sound';
import type { RoomEvent, RoomState } from '../types';
import { rankForScore } from '../utils/ranking';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import { isTeamWithResult, totalScore } from '../shared/results.mjs';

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
  onBet: (amount: number) => void;
  onAskPoints: (amount: number) => void;
  onProfile: (name: string, emoji: string) => void;
  onEliminate: (index: number) => void;
}

export default function TeamPhone({
  roomCodeFromUrl, room, teamId, status, error, onJoin, onBuzz, onAnswer, onBet, onAskPoints, onProfile, onEliminate,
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
  const [auctionBetValue, setAuctionBetValue] = useState(0);
  const [auctionBetSent, setAuctionBetSent] = useState(false);
  const [askPointsValue, setAskPointsValue] = useState('100');
  const [askPointsSent, setAskPointsSent] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const lastSeq = useRef(0);

  const me = room?.teams.find((t) => t.id === teamId && t.claimed) || null;
  const question = room?.stage === 'question' ? room.question : null;
  const gameEvent = room?.stage === 'event' ? room.event : null;
  const finalTheme = room?.final.current || null;
  const finalTurnTeam = room?.final.turnTeamId
    ? room.teams.find((team) => team.id === room.final.turnTeamId) || null
    : null;
  const myFinalTurn = Boolean(room && me && room.final.turnTeamId === me.id);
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
  useEffect(() => { setBetValue(me?.bet || 0); }, [me?.bet, room?.stage]);
  useEffect(() => { if (room?.stage !== 'final-bets') setBetSent(false); }, [room?.stage]);
  useEffect(() => {
    setAuctionBetValue(0);
    setAuctionBetSent(false);
    setAskPointsValue('100');
    setAskPointsSent(false);
  }, [room?.currentId, room?.stage]);

  const buzzRank = useMemo(() => (me && room ? room.buzzOrder.indexOf(me.id) : -1), [me, room]);
  const displayTeams = useMemo(() => (room ? fixedSlotOrder(room.teams) : []), [room]);
  const ranked = useMemo(() => displayTeams.filter(isTeamWithResult), [displayTeams]);
  const recentEvents: RoomEvent[] = room ? room.events.slice(-5).reverse() : [];

  if (!me || !room) {
    const taken = room?.teams.filter((t) => t.claimed).map((t) => t.slot) || [];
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

          <label className="relative block text-[#e8dcc8]/60 text-xs uppercase tracking-widest mb-2">Код комнаты</label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder="НАПРИМЕР K7M4P"
            className="relative w-full bg-[#0d2818] border-2 border-[#c9a84c]/30 rounded-xl px-4 py-3.5 text-center text-[#c9a84c] text-2xl font-black tracking-[0.3em] uppercase focus:outline-none focus:border-[#c9a84c] mb-5"
          />

          {passwordRequired && (
            <>
              <label className="relative block text-[#e8dcc8]/60 text-xs uppercase tracking-widest mb-2">Пароль для подключения</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                placeholder="Пароль от ведущего"
                minLength={4}
                maxLength={12}
                className="relative w-full bg-[#0d2818] border-2 border-[#c9a84c]/30 rounded-xl px-4 py-3 text-center text-[#c9a84c] text-xl font-black tracking-widest uppercase focus:outline-none focus:border-[#c9a84c] mb-5"
              />
              <p className="-mt-3 mb-5 text-xs text-[#e8dcc8]/35">Пароль показывает ведущий на экране.</p>
            </>
          )}

          <label className="relative block text-[#e8dcc8]/60 text-xs uppercase tracking-widest mb-2">Выберите аватар</label>
          <div className="relative grid grid-cols-6 gap-2 mb-5">
            {EMOJIS.map((e) => (
              <button
                key={e}
                onClick={() => setEmoji(e)}
                className={`aspect-square rounded-xl text-2xl flex items-center justify-center border-2 transition ${
                  emoji === e ? 'bg-[#c9a84c]/20 border-[#c9a84c] scale-110' : 'bg-[#0d2818]/60 border-transparent hover:border-[#c9a84c]/30'
                }`}
              >{e}</button>
            ))}
          </div>

          <label className="relative block text-[#e8dcc8]/60 text-xs uppercase tracking-widest mb-2">Название команды</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 24))}
            placeholder="Например: Аура-фармеры"
            maxLength={24}
            className="relative w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-xl px-4 py-3 text-[#e8dcc8] focus:outline-none focus:border-[#c9a84c] mb-3"
          />

          {room && taken.length > 0 && taken.length < 3 && (
            <>
              <label className="relative block text-[#e8dcc8]/60 text-xs uppercase tracking-widest mb-2">Свободное место</label>
              <div className="relative flex gap-2 mb-4">
                {[2, 1, 0].map((s) => (
                  <button
                    key={s}
                    disabled={taken.includes(s)}
                    onClick={() => setSlot(s)}
                    className={`flex-1 py-2.5 rounded-xl border text-sm font-bold transition ${
                      taken.includes(s)
                        ? 'opacity-25 bg-[#0d2818] border-white/10 cursor-not-allowed text-[#e8dcc8]'
                        : (slot ?? -1) === s
                          ? 'bg-[#c9a84c]/20 border-[#c9a84c] text-[#c9a84c]'
                          : 'bg-[#0d2818] border-[#c9a84c]/25 text-[#e8dcc8]/70'
                    }`}
                  >Место {s + 1}</button>
                ))}
              </div>
            </>
          )}

          <button
            disabled={code.length < 4 || status !== 'online' || (passwordRequired && normalizedPassword.length < 4)}
            onClick={() => onJoin({ code, name, emoji, slot, password: normalizedPassword })}
            className="btn-gold relative w-full rounded-xl py-4 text-lg font-black"
          >
            {status === 'online' ? '⚡ Подключиться к шоу' : 'Подключаемся...'}
          </button>
          {!roomCodeFromUrl && (
            <a href={window.location.pathname} className="relative mt-4 block text-center text-sm text-[#e8dcc8]/55 hover:text-[#f1d67f]">← На главную</a>
          )}
        </div>
      </div>
    );
  }

  const auction = room.modifier?.id === 'auction' ? room.modifier : null;
  const askPoints = room.modifier?.id === 'ask_points' ? room.modifier : null;
  const askPointsPending = Boolean(askPoints && askPoints.resolution !== 'awarded' && askPoints.resolution !== 'none');
  const numericAskPoints = Number(askPointsValue);
  const validAskPoints = Number.isFinite(numericAskPoints) && numericAskPoints !== 0 && Math.abs(numericAskPoints) <= 1000000;
  const auctionParticipant = Boolean(auction && auction.teamId === me.id);
  const auctionAnswerBlocked = Boolean(auction && (!auctionParticipant || !auction.betPlaced));
  const modifierRestricted = Boolean(auction?.teamId && auction.teamId !== me.id);
  const modifierTeam = room.modifier?.teamId
    ? room.teams.find((team) => team.id === room.modifier?.teamId)
    : null;
  const canBuzz = room.stage === 'question' && !room.answerVisible && buzzRank === -1 && !modifierRestricted;
  const canEventBuzz = Boolean(gameEvent?.id === 'gift' && !gameEvent.applied && buzzRank === -1);
  const answerBlocked = modifierRestricted || auctionAnswerBlocked;

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-12 sm:px-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3 rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/85 p-2.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-xl" style={{ borderColor: me.color }}>{me.emoji}</span>
          <div>
            <div className="text-[#e8dcc8] font-bold text-base leading-tight truncate max-w-[38vw] sm:max-w-[220px]">{me.name}</div>
            <div className="text-[#c9a84c]/60 text-[11px] tracking-widest font-bold">КОД {room.code}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing((v) => !v)}
            className="w-9 h-9 rounded-xl bg-white/5 text-[#e8dcc8]/50 flex items-center justify-center"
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
        <div className="bg-[#1a3a2a] rounded-2xl p-4 border border-[#c9a84c]/30 mb-3 flex gap-2">
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value.slice(0, 24))}
            className="min-w-0 flex-1 bg-[#0d2818] border border-[#c9a84c]/30 rounded-xl px-3 py-2 text-[#e8dcc8] text-sm"
          />
          <button
            onClick={() => { onProfile(editName, emoji); setEditing(false); }}
            className="px-4 rounded-xl bg-[#c9a84c] text-[#1a3a2a] font-bold text-sm"
          >OK</button>
        </div>
      )}

      {/* Score */}
      <div className="rounded-2xl bg-gradient-to-r from-[#3b4a27]/95 to-[#0d2818]/95 border border-[#c9a84c]/45 p-4 shadow-xl mb-4 flex items-center justify-between">
        <div>
          <div className="text-[#e8dcc8]/45 text-[11px] uppercase tracking-widest">Ваш счёт</div>
          <div className="text-[#c9a84c] text-4xl font-black tabular-nums leading-none mt-1">{totalScore(me)}</div>
        </div>
        <div className="text-right">
          <div className="text-[#e8dcc8]/45 text-[11px] uppercase tracking-widest">Место</div>
          <div className="text-[#e8dcc8] text-2xl font-black">
            #{rankForScore(ranked, totalScore(me))} <span className="text-sm font-normal opacity-40">из {ranked.length}</span>
          </div>
        </div>
      </div>

      {/* Main interactive area */}
      {room.stage === 'event' && gameEvent && (
        <div className="ny-card mb-4 animate-slide-up p-5 text-center">
          <div className="text-5xl">{gameEvent.emoji}</div>
          <h2 className="title-gold mt-2 text-2xl">{gameEvent.name}</h2>
          <p className="mt-3 text-sm leading-relaxed text-[#e8dcc8]/70">{gameEvent.description}</p>
          {gameEvent.id === 'gift' && (
            <div className="mt-4">
              <div className="text-4xl font-black text-[#c9a84c]">{gameEvent.value ?? '?'}</div>
              <div className="mt-1 text-xs uppercase tracking-wider text-[#e8dcc8]/45">номинал вопроса</div>
              {!gameEvent.applied ? (
                <button
                  disabled={!canEventBuzz}
                  onClick={onBuzz}
                  className={`mt-5 w-full rounded-2xl py-4 text-lg font-black transition ${canEventBuzz ? 'bg-gradient-to-r from-[#e74c3c] to-[#ff6b4a] text-white shadow-xl' : 'bg-[#0d2818] text-[#e8dcc8]/30'}`}
                ><Zap className="mr-2 inline h-5 w-5" />{buzzRank === -1 ? 'ЖМУ КНОПКУ!' : 'Вы уже нажали'}</button>
              ) : (
                <div className="mt-5 rounded-xl bg-green-500/15 p-3 font-bold text-green-300">✓ Подарок начислен</div>
              )}
            </div>
          )}
          {gameEvent.teamId && (
            <div className="mt-4 text-sm text-[#c9a84c]">
              Команда: {room.teams.find((team) => team.id === gameEvent.teamId)?.emoji} {room.teams.find((team) => team.id === gameEvent.teamId)?.name}
            </div>
          )}
          {gameEvent.id !== 'gift' && (
            <p className="mt-5 text-sm text-[#e8dcc8]/50">Это событие управляется ведущим на общем экране.</p>
          )}
        </div>
      )}

      {room.stage === 'question' && question && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="flex items-center justify-center gap-2 mb-3">
            <span className="px-3 py-1 rounded-full bg-[#c9a84c]/15 text-[#c9a84c] text-xs font-bold uppercase tracking-wider">
              {question.category}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#c9a84c] text-[#1a3a2a] text-sm font-black">
              {question.value ?? '?'}
            </span>
          </div>
          {question.valueHidden && (
            <div className="mb-3 text-center text-xs font-bold uppercase tracking-wider text-[#e8dcc8]/50">
              Номинал скрыт · ожидаем ставку аукциона
            </div>
          )}
          {room.modifier && (
            <div className="mb-3 rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3 text-center">
              <div className="text-[#c9a84c] font-bold text-sm">
                {room.modifier.emoji} {room.modifier.name}
              </div>
              <div className="text-[#e8dcc8]/65 text-xs mt-1 leading-relaxed">{room.modifier.description}</div>
              {modifierTeam && (
                <div className="text-[#c9a84c]/75 text-xs mt-1">Команда: {modifierTeam.emoji} {modifierTeam.name}</div>
              )}
              {modifierRestricted && <div className="text-red-300 text-xs mt-1">Сейчас отвечает другая команда</div>}
            </div>
          )}
          {room.roundModifier && (
            <div className="mb-3 rounded-xl border border-blue-400/30 bg-blue-500/10 p-3 text-center">
              <div className="text-sm font-bold text-blue-300">{room.roundModifier.emoji} {room.roundModifier.name}</div>
              <div className="mt-1 text-xs text-[#e8dcc8]/65">
                {room.immunityTeamId === me.id ? 'Ваш иммунитет действует до конца раунда' : room.roundModifier.description}
              </div>
            </div>
          )}
          <p className="text-[#e8dcc8] text-lg sm:text-xl text-center leading-relaxed mb-5">
            {question.question}
          </p>
          <MediaBlock image={question.image} audio={question.audio} phone />

          {room.answerVisible ? (
            <div className="rounded-2xl bg-[#c9a84c]/15 border border-[#c9a84c]/40 p-4 text-center animate-slide-up">
              <div className="text-[#c9a84c]/60 text-xs uppercase tracking-widest mb-1">Правильный ответ</div>
              <div className="text-[#c9a84c] text-xl font-bold">✨ {question.answer}</div>
            </div>
          ) : (
            <>
              <button
                disabled={!canBuzz}
                onClick={onBuzz}
                className={`relative w-full py-5 rounded-2xl font-black text-xl flex items-center justify-center gap-2 transition-all select-none ${
                  canBuzz
                    ? 'bg-gradient-to-r from-[#e74c3c] to-[#ff6b4a] text-white shadow-xl shadow-red-600/30 active:scale-95 hover:brightness-110 animate-glow'
                    : buzzRank === 0
                      ? 'bg-green-500/20 text-green-300 border border-green-500/40'
                      : 'bg-[#0d2818] text-[#e8dcc8]/30 border border-white/10'
                }`}
              >
                <Zap className="w-6 h-6 fill-current" />
                {buzzRank === -1 ? 'ЖМУ КНОПКУ!' : buzzRank === 0 ? 'Я ПЕРВЫЙ! 🤩' : `Очередь №${buzzRank + 1}`}
              </button>

              {auction && (
                <div className="mt-3 rounded-xl border border-[#c9a84c]/30 bg-[#0d2818]/60 p-3 text-center">
                  {auction.teamId === me.id ? (
                    auction.betPlaced ? (
                      <div>
                        <div className="font-bold text-[#c9a84c]">✓ Ваша ставка аукциона: {auction.amount}</div>
                        {auctionBetSent && <div className="mt-2 text-xs text-green-400">✓ Ставка принята</div>}
                      </div>
                    ) : (
                      <>
                        <div className="text-sm font-bold text-[#c9a84c]">Вы первый на кнопке — назначьте ставку</div>
                        <div className="mt-2 flex gap-2">
                          <input
                            type="number"
                            min={1}
                            max={1000000}
                            value={auctionBetValue}
                            onChange={(e) => setAuctionBetValue(Math.min(1000000, Math.max(0, Math.round(Number(e.target.value) || 0))))}
                            className="min-w-0 flex-1 rounded-lg border border-[#c9a84c]/40 bg-[#0d2818] px-3 py-2 text-center text-lg font-black text-[#c9a84c]"
                            aria-label="Ставка аукциона"
                          />
                          <button
                            disabled={auctionBetValue <= 0}
                            onClick={() => { onBet(auctionBetValue); setAuctionBetSent(true); }}
                            className="rounded-lg border border-[#c9a84c]/40 bg-[#c9a84c]/20 px-3 py-2 text-sm font-bold text-[#c9a84c] disabled:opacity-30"
                          >Принять</button>
                        </div>
                      </>
                    )
                  ) : (
                    <div className="text-xs text-[#e8dcc8]/55">
                      {auction.teamId ? `Ставку назначает ${modifierTeam?.name || 'другая команда'}` : 'Нажмите кнопку, затем назначьте ставку'}
                    </div>
                  )}
                </div>
              )}

              {askPoints && (
                <div className="mt-3 rounded-xl border border-[#c9a84c]/30 bg-[#0d2818]/60 p-3 text-center">
                  <div className="text-sm font-bold text-[#c9a84c]">🎁 Попроси очки</div>
                  {askPoints.teamId === me.id && askPointsPending ? (
                    askPoints.requestedAmount === null || askPoints.requestedAmount === undefined ? (
                      <div className="mt-2">
                        <div className="text-xs text-[#e8dcc8]/60">Укажите сумму, которую хотите попросить у ведущего</div>
                        <div className="mt-2 flex gap-2">
                          <input
                            type="number"
                            min={-1000000}
                            max={1000000}
                            value={askPointsValue}
                            onChange={(e) => setAskPointsValue(e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-[#c9a84c]/40 bg-[#0d2818] px-3 py-2 text-center text-lg font-black text-[#c9a84c]"
                            aria-label="Запрашиваемая сумма очков"
                          />
                          <button
                            disabled={!validAskPoints || askPointsSent}
                            onClick={() => {
                              onAskPoints(Math.round(numericAskPoints));
                              setAskPointsSent(true);
                            }}
                            className="rounded-lg border border-[#c9a84c]/40 bg-[#c9a84c]/20 px-3 py-2 text-sm font-bold text-[#c9a84c] disabled:opacity-30"
                          >
                            {askPointsSent ? 'Отправлено' : 'Попросить'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-sm font-bold text-green-300">
                        ✓ Вы попросили {askPoints.requestedAmount > 0 ? '+' : ''}{askPoints.requestedAmount} очков.
                        <div className="mt-1 text-xs font-normal text-[#e8dcc8]/55">Теперь решение за ведущим</div>
                      </div>
                    )
                  ) : askPoints.resolution === 'awarded' ? (
                    <div className="mt-2 text-sm font-bold text-green-300">✓ Ведущий начислил {askPoints.amount ?? 0} очков</div>
                  ) : askPoints.resolution === 'none' ? (
                    <div className="mt-2 text-sm text-[#e8dcc8]/60">Ведущий выбрал не начислять очки</div>
                  ) : (
                    <div className="mt-2 text-xs text-[#e8dcc8]/55">Запрос может отправить первая команда после кнопки</div>
                  )}
                </div>
              )}

              <div className="relative flex gap-2 mt-3">
                <input
                  value={answerText}
                  disabled={answerBlocked}
                  onChange={(e) => setAnswerText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && answerText.trim() && !answerBlocked) { onAnswer(answerText); setSentAnswer(answerText); } }}
                  placeholder={modifierRestricted ? 'Отвечает другая команда' : auctionAnswerBlocked ? 'Сначала назначьте ставку аукциона' : 'Написать ответ ведущему...'}
                  className="min-w-0 flex-1 bg-[#0d2818] border border-[#c9a84c]/25 rounded-xl px-3 py-3 text-[#e8dcc8] text-sm focus:outline-none focus:border-[#c9a84c] disabled:opacity-40"
                />
                <button
                  disabled={!answerText.trim() || answerBlocked}
                  onClick={() => { onAnswer(answerText); setSentAnswer(answerText); }}
                  className="px-4 rounded-xl bg-[#c9a84c]/20 border border-[#c9a84c]/40 text-[#c9a84c] disabled:opacity-30"
                ><Send className="w-4 h-4" /></button>
              </div>
              {(sentAnswer || me.answer) && <div className="text-green-400/80 text-xs mt-2 text-center">✓ Ответ отправлен ведущему</div>}
            </>
          )}
        </div>
      )}

      {room.stage === 'final-themes' && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="text-center mb-3">
            <div className="text-[#c9a84c] text-2xl font-black">🎄 ФИНАЛ · ОТСЕВ ТЕМ</div>
            <div className="text-[#e8dcc8]/60 text-xs mt-1">Осталось тем: {room.final.remaining}</div>
          </div>
          <p className="text-center text-sm text-[#e8dcc8]/70 mb-4">
            {myFinalTurn
              ? 'Твой ход — нажми на тему, которую нужно убрать.'
              : finalTurnTeam
                ? `Сейчас ход команды ${finalTurnTeam.emoji} ${finalTurnTeam.name}.`
                : 'Ожидаем подключение команды.'}
          </p>
          <div className="grid gap-2">
            {room.final.themes.map((theme, poolIndex) => {
              const index = room.final.themeIndices[poolIndex] ?? poolIndex;
              return (
                <button
                  type="button"
                  key={`${index}-${theme}`}
                  disabled={!myFinalTurn}
                  onClick={() => onEliminate(index)}
                  className="flex items-center gap-3 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/60 p-3 text-left text-[#e8dcc8] enabled:hover:border-[#c9a84c] enabled:hover:bg-[#c9a84c]/10 disabled:cursor-default"
                >
                  <span className="w-8 h-8 shrink-0 rounded-lg bg-[#c9a84c]/15 text-[#c9a84c] flex items-center justify-center font-black">
                    {poolIndex + 1}
                  </span>
                  <span className="flex-1 font-bold">{theme}</span>
                  {myFinalTurn && <span className="text-xs text-[#c9a84c]">Убрать →</span>}
                </button>
              );
            })}
          </div>
          <p className="text-center text-[#e8dcc8]/40 text-xs mt-3">
            Ходы по очереди: команда 1 → команда 2 → команда 3. Когда останется одна тема, начнутся ставки.
          </p>
        </div>
      )}

      {room.stage === 'final-bets' && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="text-center mb-3">
            <div className="text-[#c9a84c] text-2xl font-black" style={{ fontFamily: "'Playfair Display', serif" }}>
              🎯 ФИНАЛ · СТАВКА
            </div>
            <div className="text-[#e8dcc8]/60 text-xs mt-1">Тема: {finalTheme?.theme}</div>
          </div>
          <div className="relative flex flex-wrap gap-2 justify-center mb-4">
            {[0, 0.25, 0.5, 1].map((p) => (
              <button
                key={p}
                onClick={() => setBetValue(Math.round(Math.max(0, me.score) * p))}
                className="px-4 py-2 rounded-xl bg-[#0d2818] border border-[#c9a84c]/25 text-[#c9a84c] text-sm font-bold"
              >{p === 0 ? '0' : p === 1 ? 'ВСЁ' : `${p * 100}%`}</button>
            ))}
          </div>
          <input
            type="number"
            min={0}
            max={Math.max(0, me.score)}
            value={betValue}
            onChange={(e) => setBetValue(Math.min(Math.max(0, Number(e.target.value) || 0), Math.max(0, me.score)))}
            className="relative w-full bg-[#0d2818] border-2 border-[#c9a84c]/40 rounded-xl px-4 py-3 text-center text-[#c9a84c] text-3xl font-black mb-3 focus:outline-none focus:border-[#c9a84c]"
          />
          <button
            onClick={() => { onBet(betValue); setBetSent(true); }}
            className="btn-gold relative w-full rounded-xl py-4 text-lg font-black"
          >
            {betSent && me.bet === betValue ? <span className="inline-flex items-center gap-2"><Check className="w-5 h-5" /> Ставка {me.bet} принята</span> : 'ПОДТВЕРДИТЬ СТАВКУ'}
          </button>
          <p className="text-center text-[#e8dcc8]/40 text-xs mt-2">Не больше вашего счёта ({me.score})</p>
        </div>
      )}

      {(room.stage === 'final-question' || room.stage === 'final-answer') && finalTheme && (
        <div className="ny-card mb-4 animate-slide-up p-5">
          <div className="text-center text-[#c9a84c] text-xs uppercase tracking-widest mb-2">
            Финал · {finalTheme.theme} · ставка {me.bet}
          </div>
          <p className="text-[#e8dcc8] text-lg leading-relaxed text-center mb-4">{finalTheme.question}</p>
          <MediaBlock image={finalTheme.image} audio={finalTheme.audio} phone />
          {room.stage === 'final-question' ? (
            <div className="relative flex gap-2">
              <input
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && answerText.trim()) onAnswer(answerText); }}
                placeholder="Ваш ответ..."
                className="min-w-0 flex-1 bg-[#0d2818] border border-[#c9a84c]/25 rounded-xl px-3 py-3 text-[#e8dcc8] text-sm"
              />
              <button disabled={!answerText.trim()} onClick={() => onAnswer(answerText)} className="px-4 rounded-xl bg-[#c9a84c]/20 text-[#c9a84c] disabled:opacity-30">
                <Send className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#c9a84c]/15 border border-[#c9a84c]/40 p-4 text-center">
              <div className="text-[#c9a84c]/60 text-xs uppercase tracking-widest mb-1">Правильный ответ</div>
              <div className="text-[#c9a84c] text-lg font-bold">✨ {finalTheme.answer}</div>
            </div>
          )}
        </div>
      )}

      {room.stage === 'results' && (
        <div className="ny-card mb-4 animate-slide-up p-5 text-center">
          <Trophy className="w-12 h-12 text-[#c9a84c] mx-auto mb-2" />
          <h2 className="text-2xl font-black text-[#c9a84c] mb-3">Игра окончена!</h2>
          {displayTeams.map((t) => (
            <div key={t.id} className={`flex items-center gap-2 rounded-xl p-2.5 mb-1.5 ${t.id === me.id ? 'bg-[#c9a84c]/15 border border-[#c9a84c]/30' : 'bg-[#0d2818]/50'}`}>
              <span className="text-xl">{isTeamWithResult(t) ? ['🥇', '🥈', '🥉'][rankForScore(ranked, totalScore(t)) - 1] : '—'}</span>
              <span>{t.emoji}</span>
              <span className="flex-1 text-left text-[#e8dcc8] text-sm font-semibold truncate">{t.name}</span>
              <span className="text-[#c9a84c] font-bold">{totalScore(t)}</span>
            </div>
          ))}
        </div>
      )}

      {(room.stage === 'lobby' || room.stage === 'board') && (
        <div className="ny-card mb-4 p-8 text-center">
          <div className="mb-3 animate-float text-5xl">🎄</div>
          <p className="text-[#e8dcc8] font-semibold">Вы в команде — ждём вопрос от ведущего</p>
          <p className="text-[#e8dcc8]/40 text-xs mt-1">Как только откроется вопрос, появится кнопка ответа</p>
        </div>
      )}

      {/* Event feed */}
      {recentEvents.length > 0 && (
        <div className="mt-auto pt-3">
          <div className="text-[#e8dcc8]/35 text-[10px] uppercase tracking-widest mb-2">Что происходит</div>
          <div className="space-y-1.5">
            {recentEvents.map((ev) => (
              <div key={ev.id} className="text-xs text-[#e8dcc8]/60 bg-[#0d2818]/60 rounded-lg px-3 py-2 border border-white/5 truncate">
                {ev.text}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
