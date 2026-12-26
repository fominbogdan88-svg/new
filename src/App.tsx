import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QrCode, X, Radio, Copy, Check, Users, Settings, LogOut } from 'lucide-react';
import { DECKS, findQuestion, categoryOf } from './data';
import { ShowConnection, adminShareUrl, hostShareUrl, roomShareUrl, wsUrl, type ConnStatus, type Handlers } from './lib/connection';
import { playTone } from './lib/sound';
import Scenery from './components/Scenery';
import HostLobby from './components/HostLobby';
import GameBoard from './components/GameBoard';
import QuestionModal from './components/QuestionModal';
import { FinalThemeSelection, FinalBetting, FinalQuestionView, GameOver } from './components/FinalRound';
import QRCode from './components/QRCode';
import TeamPhone from './components/TeamPhone';
import AdminLogin from './components/AdminLogin';
import AdminPanel from './components/AdminPanel';
import { toUiTeams, type RoomAccess, type RoomState } from './types';

type Role = 'host' | 'team' | null;
type Session = { code: string; role: 'host' | 'team'; token: string; teamId?: string };

const SESSION_KEY = 'svoyak_session';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
};
const loadSession = (): Session | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};
const saveSession = (s: Session | null) => {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
};

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || null;
  const isAdminUrl = params.get('admin') === '1';
  const isHostUrl = params.get('host') === '1' && !isAdminUrl;
  const saved = loadSession();

  const [role, setRole] = useState<Role>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [access, setAccess] = useState<RoomAccess | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const connRef = useRef<ShowConnection | null>(null);
  const lastSeq = useRef(0);

  const connectTo = useCallback((url: string, token: string | null, handlers: Partial<Handlers>) => {
    connRef.current?.close();
    connRef.current = new ShowConnection(url, token, handlers);
  }, []);

  // Auto-connect only after checking the URL mode. Host and admin pages never
  // become host views merely because a public room state was received.
  useEffect(() => {
    const handlers: Partial<Handlers> = {
      onStatus: setStatus,
      onState: (r: RoomState) => setRoom(r),
      onError: (msg: string) => {
        setError(msg);
        if (msg === 'Сессия не найдена') {
          if (isAdminUrl || isHostUrl) {
            setRole(null);
            setHostToken(null);
            saveSession(null);
          } else if (roomParam) {
            saveSession(null);
            setRole('team');
            setTeamId(null);
          }
        }
      },
      onAuthed: (authedRole: 'host' | 'team', r: RoomState, token?: string, authedAccess?: RoomAccess, authedTeamId?: string) => {
        setRoom(r);
        setError(null);
        if (authedRole === 'host') {
          const nextToken = token || null;
          setRole('host');
          setHostToken(nextToken);
          if (nextToken && roomParam) saveSession({ code: roomParam, role: 'host', token: nextToken });
          if (authedAccess) setAccess(authedAccess);
        } else {
          setRole('team');
          setTeamId(authedTeamId || saved?.teamId || null);
        }
      },
    };
    const hasHostSession = saved?.role === 'host' && saved.code === roomParam;
    if (roomParam && (isAdminUrl || isHostUrl)) {
      if (hasHostSession) {
        // Wait for `authed` before rendering any host controls.
        connectTo(wsUrl(roomParam), saved?.token || null, handlers);
      } else {
        setStatus('online');
      }
    } else if (roomParam && saved?.role === 'team' && saved.code === roomParam) {
      setRole('team');
      setTeamId(saved.teamId || null);
      connectTo(wsUrl(roomParam), saved.token, handlers);
    } else if (roomParam) {
      // Phone opened a QR link: connect read-only to see teams & validate code.
      setRole('team');
      connectTo(wsUrl(roomParam), null, handlers);
    } else {
      setStatus('online');
    }
    return () => { connRef.current?.close(); connRef.current = null; };
  }, []);

  // Sound cues from server events
  useEffect(() => {
    if (!room || role !== 'host') return;
    const fresh = room.events.filter((e) => e.id > lastSeq.current);
    lastSeq.current = room.seq;
    const kinds = new Set(fresh.map((e) => e.kind));
    if (kinds.has('buzz')) playTone('buzz');
    if (kinds.has('correct')) playTone('correct');
    if (kinds.has('wrong')) playTone('wrong');
    if (kinds.has('reveal')) playTone('reveal');
    if (kinds.has('start')) playTone('start');
    if (kinds.has('final')) playTone('final');
  }, [room, role]);

  const send = useCallback((msg: object) => connRef.current?.send(msg), []);

  // Ошибки ведущего во время игры скрываются сами.
  useEffect(() => {
    if (!error || role !== 'host') return;
    const timer = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [error, role]);

  // Новый этап всегда открывается сверху, а не с прежней прокруткой.
  useEffect(() => { window.scrollTo(0, 0); }, [room?.stage === 'question' ? 'board' : room?.stage, room?.roundIndex]);

  // Host keyboard shortcuts
  useEffect(() => {
    if (role !== 'host' || !room) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      // Открытое окно перехватывает клавиши: Esc закрывает его, а не вопрос.
      if (adminOpen || qrOpen) {
        if (e.key === 'Escape') { setAdminOpen(false); setQrOpen(false); }
        return;
      }
      if (room.stage === 'question') {
        if (e.code === 'Space') {
          e.preventDefault();
          send({ t: room.answerVisible ? 'host:hide' : 'host:reveal' });
        }
        if (e.key === 'Escape') send({ t: 'host:close' });
        if (['1', '2', '3'].includes(e.key)) {
          const team = room.teams[Number(e.key) - 1];
          if (team) send({ t: 'host:verdict', teamId: team.id, verdict: e.shiftKey ? 'wrong' : 'correct' });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role, room, send, adminOpen, qrOpen]);

  const createRoom = (deckId: string) => {
    setError(null);
    const code = randomCode();
    const url = wsUrl(code, true, deckId);
    connectTo(url, null, {
      onStatus: setStatus,
      onState: (r: RoomState) => setRoom(r),
      onError: setError,
      onCreated: (createdCode, token, r, createdAccess) => {
        setRole('host');
        setHostToken(token);
        setRoom(r);
        if (createdAccess) setAccess(createdAccess);
        saveSession({ code: createdCode, role: 'host', token });
        window.history.replaceState(null, '', `${location.pathname}?room=${createdCode}&host=1`);
      },
    });
    // Локальный сервер создаёт комнату по этому сообщению; Cloudflare-воркер игнорирует дубль.
    connRef.current?.send({ t: 'create', deckId });
  };

  const joinTeam = (data: { code: string; name: string; emoji: string; slot?: number; password: string }) => {
    setError(null);
    const code = data.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    connectTo(wsUrl(code), null, {
      onStatus: setStatus,
      onState: (r: RoomState) => setRoom(r),
      onError: setError,
      onJoined: (tid, _slot, token, r) => {
        setRole('team');
        setTeamId(tid);
        setRoom(r);
        saveSession({ code, role: 'team', token, teamId: tid });
        window.history.replaceState(null, '', `${location.pathname}?room=${code}`);
      },
    });
    // Queued until the socket opens
    connRef.current?.send({ t: 'join', ...data, code });
  };

  const loginAdmin = (password: string) => {
    if (!roomParam) return;
    setError(null);
    const normalized = password.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    connectTo(wsUrl(roomParam), normalized, {
      onStatus: setStatus,
      onState: (r: RoomState) => setRoom(r),
      onError: setError,
      onAuthed: (authedRole: 'host' | 'team', r: RoomState, token?: string, authedAccess?: RoomAccess) => {
        if (authedRole !== 'host') {
          setError('Это ссылка только для админ-пульта');
          return;
        }
        const nextToken = token || null;
        setRole('host');
        setHostToken(nextToken);
        setRoom(r);
        setError(null);
        if (nextToken) saveSession({ code: roomParam, role: 'host', token: nextToken });
        if (authedAccess) setAccess(authedAccess);
        window.history.replaceState(null, '', `${location.pathname}?room=${roomParam}&${isAdminUrl ? 'admin=1' : 'host=1'}`);
      },
    });
  };

  const deck = room ? DECKS[room.deckId] : null;
  const uiTeams = useMemo(() => (room ? toUiTeams(room) : []), [room]);
  const question = room && deck && room.stage === 'question' ? findQuestion(deck, room.currentId) : null;
  const finalTheme = room && deck && room.finalThemeIndex !== null ? deck.final.themes[room.finalThemeIndex] : null;
  const roundData = room && deck ? deck.rounds[room.roundIndex] : null;
  const roundAllAnswered = !!room && !!roundData && roundData.categories.every((c) =>
    c.questions.every((q) => room.answered.includes(q.id))
  );
  const nextRoundLabel = !deck || !room ? '' :
    room.roundIndex < deck.rounds.length - 1
      ? `Перейти к Раунду ${room.roundIndex + 2} →`
      : 'Перейти к Финалу →';

  const copyLink = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(roomShareUrl(room.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { window.prompt('Скопируйте ссылку:', roomShareUrl(room.code)); }
  };

  const copyAdminLink = async () => {
    if (!room) return;
    const link = adminShareUrl(room.code);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { window.prompt('Скопируйте ссылку админ-пульта:', link); }
  };

  const goToBoard = () => {
    if (room) window.location.assign(hostShareUrl(room.code));
  };

  const resetAll = () => {
    saveSession(null);
    setRole(null);
    setRoom(null);
    setHostToken(null);
    setAccess(null);
    setAdminOpen(false);
    setTeamId(null);
    setError(null);
    connRef.current?.close();
    connRef.current = null;
    window.history.replaceState(null, '', location.pathname);
    setStatus('online');
  };

  // ---------- TEAM VIEW ----------
  if (role === 'team') {
    return (
      <div className="relative min-h-screen overflow-x-hidden">
        <Scenery />
        <div className="relative z-10">
          <TeamPhone
            roomCodeFromUrl={roomParam}
            room={room}
            teamId={teamId}
            status={status}
            error={error}
            onJoin={joinTeam}
            onBuzz={() => send({ t: 'team:buzz' })}
            onAnswer={(text) => send({ t: 'team:answer', text })}
            onBet={(amount) => send({ t: 'team:bet', amount })}
            onProfile={(name, emoji) => send({ t: 'team:profile', name, emoji })}
          />
        </div>
      </div>
    );
  }

  // ---------- ADMIN LOGIN / STANDALONE ADMIN PANEL ----------
  if (isAdminUrl) {
    if (role === 'host' && room) {
      return (
        <div className="relative min-h-screen">
          <Scenery />
          <div className="relative z-10">
        <AdminPanel
          room={room}
          deck={deck}
          access={access}
          copied={copied}
          standalone
          onClose={goToBoard}
          onCopyAdmin={copyAdminLink}
          onSaveAccess={(joinPassword, adminPassword) => {
            setAccess({ joinPassword, adminPassword });
            send({ t: 'host:set-access', joinPassword, adminPassword });
          }}
          onAction={send}
          onScoreChange={(teamSlot, delta) => send({ t: 'host:score', teamId: `t${teamSlot + 1}`, delta })}
        />
          </div>
        </div>
      );
    }
    return <AdminLogin roomCode={roomParam || ''} status={status} error={error} onLogin={loginAdmin} />;
  }

  if (isHostUrl && role !== 'host') {
    return <AdminLogin roomCode={roomParam || ''} status={status} error={error} onLogin={loginAdmin} />;
  }

  // ---------- HOST VIEW ----------
  const hasBar = Boolean(room && role === 'host');
  const exitToMenu = () => {
    if (window.confirm('Выйти из комнаты? Вернуться ведущим можно будет только по паролю админа.')) resetAll();
  };
  const barButton = 'flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition';

  return (
    <div className="relative min-h-screen overflow-x-hidden" style={{ '--bar': hasBar ? '5.5rem' : '0px' } as React.CSSProperties}>
      <Scenery />

      <div className="relative z-10">
        {room && role === 'host' && (
          <header className="flex h-[5.5rem] items-end justify-between gap-2 px-3 pb-1 md:px-6">
            <div className="title-gold hidden text-2xl md:block">🎄 СВОЯ ИГРА</div>
            <div className="ml-auto flex items-center gap-2">
              <div className={`${barButton} ${
                status === 'online' ? 'border-green-500/30 bg-[#0d2818]/85 text-green-400' : 'border-red-500/40 bg-[#0d2818]/85 text-red-300'
              }`}>
                <Radio className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{status === 'online' ? 'ОНЛАЙН' : 'ПЕРЕПОДКЛЮЧЕНИЕ'}</span>
              </div>
              <button onClick={() => setAdminOpen(true)} title="Админ-пульт" aria-label="Админ-пульт"
                className={`${barButton} border-[#c9a84c]/25 bg-[#0d2818]/85 text-[#e8dcc8]/80 hover:border-[#c9a84c]/60`}>
                <Settings className="h-4 w-4" /> <span className="hidden sm:inline">Админ</span>
              </button>
              <button onClick={() => setQrOpen(true)} title="Подключить команды"
                className={`${barButton} border-[#c9a84c]/60 bg-[#0d2818]/85 text-[#f1d67f] hover:bg-[#1a3a2a]`}>
                <QrCode className="h-4 w-4" />
                <span className="tracking-widest">{room.code}</span>
              </button>
              <button onClick={exitToMenu} title="Выйти в меню" aria-label="Выйти в меню"
                className={`${barButton} border-white/10 bg-[#0d2818]/85 text-[#e8dcc8]/55 hover:border-red-400/50 hover:text-red-300`}>
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>
        )}

        {(!isHostUrl || role === 'host') && (!room || room.stage === 'lobby') && (
          <HostLobby
            room={room}
            hostToken={hostToken}
            access={access}
            onCreate={createRoom}
            onStart={() => send({ t: 'host:start' })}
            onChangeDeck={(deckId) => send({ t: 'host:set-deck', deckId })}
            onCopyAdmin={copyAdminLink}
            onJoinAsPlayer={() => { setError(null); setRole('team'); }}
          />
        )}

        {role === 'host' && room && (room.stage === 'board' || room.stage === 'question') && roundData && (
          <>
            <GameBoard
              roundData={roundData}
              answeredQuestions={new Set(room.answered)}
              teams={uiTeams}
              onSelectQuestion={(id) => send({ t: 'host:select', qId: id })}
              onScoreChange={(teamSlot, delta) => send({ t: 'host:score', teamId: `t${teamSlot + 1}`, delta })}
              onNextRound={() => send({ t: 'host:next-round' })}
              roundLabel={`${deck?.title} · Раунд ${room.roundIndex + 1}`}
              roundIndex={room.roundIndex}
              nextLabel={nextRoundLabel}
            />
            {!roundAllAnswered && room.stage === 'board' && (
              <div className="fixed bottom-4 right-4 z-40">
                <span className="text-[11px] text-[#e8dcc8]/30 bg-[#0d2818]/80 px-3 py-1.5 rounded-lg border border-white/5">
                  Пропустить раунд можно кнопкой выше
                </span>
              </div>
            )}
          </>
        )}

        {role === 'host' && room && room.stage === 'question' && question && (
          <QuestionModal
            question={{ ...question, category: categoryOf(deck!, question.id) }}
            teams={room.teams}
            buzzOrder={room.buzzOrder}
            showAnswer={room.answerVisible}
            modifier={room.modifier}
            roundIndex={room.roundIndex}
            onReveal={() => send({ t: room.answerVisible ? 'host:hide' : 'host:reveal' })}
            onVerdict={(teamId, verdict) => send({ t: 'host:verdict', teamId, verdict })}
            onModifier={(id, config) => send({ t: 'host:modifier', id, ...config })}
            onClose={() => send({ t: 'host:close' })}
          />
        )}

        {role === 'host' && room && room.stage === 'final-themes' && deck && (
          <FinalThemeSelection
            themes={deck.final.themes}
            onSelect={(index) => send({ t: 'host:final-theme', index })}
          />
        )}

        {role === 'host' && room && room.stage === 'final-bets' && (
          <FinalBetting
            teams={room.teams}
            onOpenQuestion={() => send({ t: 'host:final-open' })}
          />
        )}

        {role === 'host' && room && (room.stage === 'final-question' || room.stage === 'final-answer') && finalTheme && (
          <FinalQuestionView
            finalQ={finalTheme}
            teams={room.teams}
            showAnswer={room.answerVisible}
            onReveal={() => send({ t: 'host:final-reveal' })}
            onVerdict={(teamId, verdict) => send({ t: 'host:final-verdict', teamId, verdict })}
            onFinish={() => send({ t: 'host:finish' })}
          />
        )}

        {role === 'host' && room && room.stage === 'results' && (
          <GameOver room={room} onRestart={() => send({ t: 'host:restart' })} />
        )}
      </div>

      {error && (!room || role === 'host') && (
        <div role="alert" className="fixed bottom-4 left-1/2 z-[90] w-max max-w-[92vw] -translate-x-1/2 rounded-xl border border-red-300/40 bg-red-800/95 px-4 py-2.5 text-center text-sm text-white shadow-2xl">
          {error}
        </div>
      )}

      {adminOpen && room && role === 'host' && (
        <AdminPanel
          room={room}
          deck={deck}
          access={access}
          copied={copied}
          onClose={() => setAdminOpen(false)}
          onCopyAdmin={copyAdminLink}
          onSaveAccess={(joinPassword, adminPassword) => {
            setAccess({ joinPassword, adminPassword });
            send({ t: 'host:set-access', joinPassword, adminPassword });
          }}
          onAction={send}
          onScoreChange={(teamSlot, delta) => send({ t: 'host:score', teamId: `t${teamSlot + 1}`, delta })}
        />
      )}

      {/* QR modal during game */}
      {qrOpen && room && role === 'host' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onClick={() => setQrOpen(false)}>
          <div className="ny-card w-full max-w-md animate-slide-up p-6 text-center sm:p-8" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setQrOpen(false)}
              aria-label="Закрыть"
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-[#e8dcc8]/60 hover:bg-white/10"
            ><X className="h-4 w-4" /></button>
            <h2 className="title-gold mb-1 px-8 text-2xl">Подключение команд</h2>
            <p className="mb-5 text-xs text-[#e8dcc8]/60">Сканируйте камерой или введите код на телефоне</p>
            <div className="mb-4 inline-block rounded-2xl border-4 border-[#c9a84c]/70"><QRCode text={roomShareUrl(room.code)} size={150} /></div>
            <div className="mb-4 text-4xl font-black tracking-[0.25em] text-[#f1d67f]">{room.code}</div>
            {access?.joinPassword && (
              <div className="mb-4 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/60 px-3 py-2 text-sm text-[#e8dcc8]/70">
                Пароль для команд: <b className="ml-1 tracking-widest text-[#f1d67f]">{access.joinPassword}</b>
              </div>
            )}
            <div className="mb-5 flex items-center justify-center gap-2 text-xs text-[#e8dcc8]/60">
              <Users className="h-4 w-4" />
              Подключено команд: {room.teams.filter((t) => t.claimed).length} из 3
            </div>
            <button onClick={copyLink} className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Ссылка скопирована!' : 'Скопировать ссылку для команд'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
