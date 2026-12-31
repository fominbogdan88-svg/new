import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QrCode, X, Radio, Copy, Check, Users, LogOut } from 'lucide-react';
import { ShowConnection, adminShareUrl, roomShareUrl, wsUrl, type ConnStatus, type Handlers } from './lib/connection';
import { playTone } from './lib/sound';
import Scenery from './components/Scenery';
import HostLobby from './components/HostLobby';
import GameBoard from './components/GameBoard';
import QuestionView from './components/QuestionView';
import { FinalThemeSelection, FinalBetting, FinalQuestionView, GameOver } from './components/FinalRound';
import QRCode from './components/QRCode';
import TeamPhone from './components/TeamPhone';
import AdminLogin from './components/AdminLogin';
import AdminPanel from './components/AdminPanel';
import ArchiveCornerButton from './components/ArchiveCornerButton';
import ThemeCornerButton from './components/ThemeCornerButton';
import { applyTheme, loadTheme } from './utils/theme';
import UpdateButton from './components/UpdateButton';
import { toUiTeams, type RoomAccess, type RoomState } from './types';
import { GAME_TITLE } from './data/meta';
import { GAME_VERSION } from './shared/version.mjs';

/** Если на сервере уже новая игра, а в браузере закеширован старый HTML — обновляем один раз. */
function reloadForNewVersion(room: RoomState | null | undefined): boolean {
  const serverVersion = room?.gameVersion;
  if (!serverVersion || serverVersion === GAME_VERSION) return false;
  const key = `svoyak_reload_${serverVersion}`;
  if (sessionStorage.getItem(key)) return false;
  sessionStorage.setItem(key, '1');
  window.location.reload();
  return true;
}

/**
 * Три отдельные роли:
 *  admin  — ведущий: всё управление и все ответы (подключается первым, создавая комнату);
 *  screen — общий экран: только табло, вопросы и очки;
 *  team   — телефон команды.
 */
type Mode = 'home' | 'admin' | 'screen' | 'team';
type Session = { code: string; token: string };

const sessionKey = (mode: Mode) => `svoyak_${mode}`;
const loadSession = (mode: Mode): Session | null => {
  try {
    const raw = localStorage.getItem(sessionKey(mode));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};
const saveSession = (mode: Mode, s: Session | null) => {
  if (s) localStorage.setItem(sessionKey(mode), JSON.stringify(s));
  else localStorage.removeItem(sessionKey(mode));
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
};
const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

const readLocation = () => {
  const params = new URLSearchParams(window.location.search);
  const code = cleanCode(params.get('room') || '') || null;
  const mode: Mode = params.get('admin') === '1' ? 'admin'
    : params.get('screen') === '1' || params.get('host') === '1' ? 'screen'
      : code || params.get('play') === '1' ? 'team' : 'home';
  return { code, mode };
};

export default function App() {
  const [{ code: urlCode, mode: initialMode }] = useState(readLocation);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [authed, setAuthed] = useState(false);
  const [controlToken, setControlToken] = useState<string | null>(null);
  const [access, setAccess] = useState<RoomAccess | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  // Оформление: ведущий задаёт его для всей комнаты (видят все экраны сразу),
  // а любой зритель может поставить своё локальное оформление — оно главнее.
  const [localTheme, setLocalTheme] = useState<string>(() => loadTheme());
  const [personalTheme, setPersonalTheme] = useState(false);
  // Панели «Оформление» и «Темы раунда» можно открыть кнопками в шапке админ-пульта.
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [archivePanelOpen, setArchivePanelOpen] = useState(false);
  const theme = personalTheme ? localTheme : (room?.theme || localTheme);

  // Оформление — только визуальный слой: ставим data-theme на <html> и
  // запоминаем выбор в localStorage. Комната, очки и вопросы не меняются.
  useEffect(() => { applyTheme(theme); }, [theme]);

  /** Кнопка в углу: локально — сразу всем, ведущий ещё и на всю комнату. */
  const selectTheme = useCallback((next: string) => {
    setLocalTheme(next);
    if (room && canControlRef.current) {
      // Ведущий меняет оформление для всей комнаты: личный выбор не нужен.
      setPersonalTheme(false);
      sendRef.current({ t: 'host:set-theme', theme: next });
      return;
    }
    // Зритель/команда: личное оформление только на этом устройстве.
    setPersonalTheme(true);
  }, [room]);

  const connRef = useRef<ShowConnection | null>(null);
  const lastSeq = useRef(0);
  const canControlRef = useRef(false);
  const sendRef = useRef<(msg: object) => void>(() => {});

  const connectTo = useCallback((url: string, token: string | null, handlers: Partial<Handlers>, view?: 'screen') => {
    connRef.current?.close();
    connRef.current = new ShowConnection(url, token, {
      ...handlers,
      onState: (room) => { if (!reloadForNewVersion(room)) handlers.onState?.(room); },
      onCreated: (code, createdToken, room, access) => {
        if (!reloadForNewVersion(room)) handlers.onCreated?.(code, createdToken, room, access);
      },
      onJoined: (teamId, slot, teamToken, room) => {
        if (!reloadForNewVersion(room)) handlers.onJoined?.(teamId, slot, teamToken, room);
      },
      onAuthed: (role, room, authedToken, access, teamId) => {
        if (!reloadForNewVersion(room)) handlers.onAuthed?.(role, room, authedToken, access, teamId);
      },
    }, view);
  }, []);

  const send = useCallback((msg: object) => connRef.current?.send(msg), []);
  sendRef.current = send;

  /** Вход ведущего или общего экрана по коду комнаты. */
  const connectStaff = useCallback((target: 'admin' | 'screen', code: string, token: string) => {
    setError(null);
    connectTo(wsUrl(code), token, {
      onStatus: setStatus,
      onState: setRoom,
      onError: (message) => {
        setError(message === 'Сессия не найдена' ? 'Неверный пароль' : message);
        if (message === 'Сессия не найдена' || message === 'Неверный пароль') {
          saveSession(target, null);
          setAuthed(false);
        }
      },
      onAuthed: (role, nextRoom, nextToken, nextAccess) => {
        if (role === 'team' || (target === 'admin' && role !== 'host')) {
          setError('Неверный пароль');
          return;
        }
        setRoom(nextRoom);
        setError(null);
        setAuthed(true);
        setControlToken(role === 'host' ? nextToken || null : null);
        if (nextAccess) setAccess(nextAccess);
        saveSession(target, { code, token: role === 'host' ? nextToken || token : token });
        window.history.replaceState(null, '', `${location.pathname}?room=${code}&${target}=1`);
      },
    }, target === 'screen' ? 'screen' : undefined);
  }, [connectTo]);

  useEffect(() => {
    if (initialMode === 'admin' || initialMode === 'screen') {
      // Общий экран на ноутбуке ведущего сразу получает право открывать вопросы.
      const admin = loadSession('admin');
      const saved = initialMode === 'screen' && admin?.code === urlCode ? admin : loadSession(initialMode);
      if (urlCode && saved?.code === urlCode) connectStaff(initialMode, urlCode, saved.token);
      else setStatus('online');
    } else if (initialMode === 'team' && urlCode) {
      const saved = loadSession('team');
      const token = saved?.code === urlCode ? saved.token : null;
      connectTo(wsUrl(urlCode), token, {
        onStatus: setStatus,
        onState: setRoom,
        onError: (message) => {
          setError(message);
          if (message === 'Сессия не найдена') { saveSession('team', null); setTeamId(null); }
        },
        onAuthed: (_role, nextRoom, _token, _access, nextTeamId) => {
          setRoom(nextRoom);
          setTeamId(nextTeamId || null);
        },
      });
    } else {
      setStatus('online');
    }
    return () => { connRef.current?.close(); connRef.current = null; };
  }, [initialMode, urlCode, connectStaff, connectTo]);

  // Звуки событий играет только общий экран.
  useEffect(() => {
    if (!room || mode !== 'screen') return;
    const fresh = room.events.filter((e) => e.id > lastSeq.current);
    const first = lastSeq.current === 0;
    lastSeq.current = room.seq;
    if (first) return;
    const kinds = new Set(fresh.map((e) => e.kind));
    for (const kind of ['buzz', 'correct', 'wrong', 'reveal', 'start', 'final'] as const) {
      if (kinds.has(kind)) playTone(kind);
    }
  }, [room, mode]);

  useEffect(() => {
    if (!error || !authed) return;
    const timer = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [error, authed]);

  // Новый этап всегда открывается сверху, а не с прежней прокруткой.
  const scrollStage = room?.stage === 'question' ? 'board' : room?.stage;
  useEffect(() => { window.scrollTo(0, 0); }, [scrollStage, room?.roundIndex]);

  const canControl = authed && Boolean(controlToken);
  canControlRef.current = canControl;

  // Кнопка в углу: сменить архив тем раунда. Доступна только ведущему и только
  // пока в текущем раунде не сыграно ни одного вопроса (и не открыт вопрос).
  const archiveMode = room?.archiveMode ?? 'mix';
  const archiveOptions = room?.archives ?? [];
  const roundStarted = Boolean(room?.board?.some((category) =>
    category.questions.some((item) => room.answered.includes(item.id))));
  const archiveLocked = Boolean(room && ((room.stage !== 'board' && room.stage !== 'lobby') || roundStarted));
  const archiveButton = canControl && room && (mode === 'admin' || mode === 'screen') ? (
    <ArchiveCornerButton
      mode={archiveMode}
      options={archiveOptions}
      open={archivePanelOpen}
      onOpenChange={setArchivePanelOpen}
      locked={archiveLocked}
      lockedHint={room.stage !== 'board' && room.stage !== 'lobby'
        ? 'Сменить архив можно на табло'
        : 'В раунде уже сыграны вопросы — архив зафиксирован до следующего раунда'}
      onSelect={(mode) => send({ t: 'host:set-archive', archive: mode })}
    />
  ) : null;

  // Горячие клавиши ведущего (без начисления очков с общего экрана).
  useEffect(() => {
    if (!canControl || !room) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT', 'AUDIO'].includes(tag)) return;
      if (qrOpen) {
        if (e.key === 'Escape') setQrOpen(false);
        return;
      }
      if (room.stage !== 'question') return;
      if (e.key === 'Escape') {
        send({ t: 'host:close' });
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        send({ t: room.answerVisible ? 'host:hide' : 'host:reveal' });
      }
      if (mode === 'admin' && ['1', '2', '3'].includes(e.key)) {
        const team = room.teams[Number(e.key) - 1];
        if (team) send({ t: 'host:verdict', teamId: team.id, verdict: e.shiftKey ? 'wrong' : 'correct' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canControl, mode, room, send, qrOpen]);

  const createRoom = () => {
    setError(null);
    const code = randomCode();
    connectTo(wsUrl(code, true), null, {
      onStatus: setStatus,
      onState: setRoom,
      onError: setError,
      onCreated: (createdCode, token, nextRoom, createdAccess) => {
        // Создатель комнаты — ведущий: он подключается первым и сразу видит админ-пульт.
        setMode('admin');
        setAuthed(true);
        setControlToken(token);
        setRoom(nextRoom);
        if (createdAccess) setAccess(createdAccess);
        saveSession('admin', { code: createdCode, token });
        window.history.replaceState(null, '', `${location.pathname}?room=${createdCode}&admin=1`);
      },
    });
    // Локальный сервер создаёт комнату по этому сообщению; Cloudflare-воркер игнорирует дубль.
    connRef.current?.send({ t: 'create' });
  };

  const joinTeam = (data: { code: string; name: string; emoji: string; slot?: number; password: string }) => {
    setError(null);
    const code = cleanCode(data.code);
    connectTo(wsUrl(code), null, {
      onStatus: setStatus,
      onState: setRoom,
      onError: setError,
      onJoined: (tid, _slot, token, nextRoom) => {
        setTeamId(tid);
        setRoom(nextRoom);
        saveSession('team', { code, token });
        window.history.replaceState(null, '', `${location.pathname}?room=${code}`);
      },
    });
    // Queued until the socket opens
    connRef.current?.send({ t: 'join', ...data, code });
  };

  const uiTeams = useMemo(() => (room ? toUiTeams(room) : []), [room]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { window.prompt('Скопируйте ссылку:', text); }
  };

  const exit = () => {
    const hint = mode === 'admin' && access
      ? ` Запишите пароль админа: ${access.adminPassword} (комната ${room?.code}).`
      : ' Вернуться можно по коду и паролю.';
    if (!window.confirm(`Выйти из комнаты?${hint}`)) return;
    saveSession(mode, null);
    window.location.assign(window.location.pathname);
  };

  const open = (target: 'admin' | 'screen' | 'play') =>
    window.location.assign(`${window.location.pathname}?${target}=1`);

  // ---------- TEAM PHONE ----------
  if (mode === 'team') {
    return (
      <div className="relative min-h-screen overflow-x-hidden">
        <Scenery theme={theme} />
        <div className="relative z-10">
          <TeamPhone
            roomCodeFromUrl={urlCode}
            room={room}
            teamId={teamId}
            status={status}
            error={error}
            onJoin={joinTeam}
            onBuzz={() => send({ t: 'team:buzz' })}
            onAnswer={(text) => send({ t: 'team:answer', text })}
            onRevealModifier={() => send({ t: 'team:reveal-modifier' })}
            onModifier={(payload) => send(payload as object)}
            onBet={(amount) => send({ t: 'team:bet', amount })}
            onProfile={(name, emoji) => send({ t: 'team:profile', name, emoji })}
            onEliminate={(index) => send({ t: 'team:final-eliminate', index })}
          />
        </div>
        <ThemeCornerButton theme={theme} onSelect={selectTheme} />
      </div>
    );
  }

  // ---------- LOGIN ----------
  if ((mode === 'admin' || mode === 'screen') && (!authed || !room)) {
    return (
      <AdminLogin
        roomCode={urlCode || ''}
        screen={mode === 'screen'}
        status={status}
        error={error || (status === 'offline' ? 'Нет связи с комнатой — проверьте код' : null)}
        onLogin={(code, password) => connectStaff(mode, code, password)}
      />
    );
  }

  const errorToast = error && (
    <div role="alert" className="fixed bottom-4 left-1/2 z-[90] w-max max-w-[92vw] -translate-x-1/2 rounded-xl border border-red-300/40 bg-red-800/95 px-4 py-2.5 text-center text-sm text-white shadow-2xl">
      {error}
    </div>
  );

  // ---------- ADMIN PANEL ----------
  if (mode === 'admin' && room && controlToken) {
    return (
      <div className="relative min-h-screen">
        <Scenery theme={theme} />
        <div className="relative z-10">
          <AdminPanel
            room={room}
            hostToken={controlToken}
            access={access}
            copied={copied}
            onClose={exit}
            onCopyAdmin={() => copyText(adminShareUrl(room.code))}
            onSaveAccess={(joinPassword, adminPassword) => {
              setAccess({ joinPassword, adminPassword });
              send({ t: 'host:set-access', joinPassword, adminPassword });
            }}
            onAction={send}
            onScoreChange={(teamSlot, delta) => send({ t: 'host:score', teamId: `t${teamSlot + 1}`, delta })}
            onOpenTheme={() => setThemePanelOpen(true)}
            onOpenArchive={() => setArchivePanelOpen(true)}
          />
        </div>
        {archiveButton}
        <ThemeCornerButton
          theme={theme}
          onSelect={selectTheme}
          open={themePanelOpen}
          onOpenChange={setThemePanelOpen}
        />
        {errorToast}
      </div>
    );
  }

  // ---------- HOME / COMMON SCREEN ----------
  const screen = mode === 'screen' ? room : null;
  const barButton = 'flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition';

  return (
    <div className="relative min-h-screen overflow-x-hidden" style={{ '--bar': screen ? '5.5rem' : '0px' } as React.CSSProperties}>
      <Scenery theme={theme} />

      <div className="relative z-10">
        {screen && (
          <header className="flex h-[5.5rem] items-end justify-between gap-2 px-3 pb-1 md:px-6">
            <div className="title-gold hidden text-2xl md:block">🎄 {GAME_TITLE.toUpperCase()}</div>
            <div className="ml-auto flex items-center gap-2">
              <div className={`${barButton} ${
                status === 'online' ? 'border-green-500/30 bg-[var(--surface)]/85 text-green-400' : 'border-red-500/40 bg-[var(--surface)]/85 text-red-300'
              }`}>
                <Radio className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{status === 'online' ? 'ОНЛАЙН' : 'ПЕРЕПОДКЛЮЧЕНИЕ'}</span>
              </div>
              <UpdateButton compact serverVersion={screen.gameVersion} />
              <button onClick={() => setQrOpen(true)} title="Подключить команды"
                className={`${barButton} border-[var(--gold)]/60 bg-[var(--surface)]/85 text-[var(--gold-soft)] hover:bg-[var(--surface-2)]`}>
                <QrCode className="h-4 w-4" />
                <span className="tracking-widest">{screen.code}</span>
              </button>
              <button onClick={exit} title="Выйти в меню" aria-label="Выйти в меню"
                className={`${barButton} border-white/10 bg-[var(--surface)]/85 text-[var(--cream)]/55 hover:border-red-400/50 hover:text-red-300`}>
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>
        )}

        {(mode === 'home' || screen?.stage === 'lobby') && (
          <HostLobby room={screen} onCreate={createRoom} onOpen={open} />
        )}

        {mode === 'home' && (
          <div className="flex justify-center px-3 pb-8">
            <UpdateButton />
          </div>
        )}

        {/*
          Табло показывается только между вопросами. Как только ведущий открыл
          вопрос, табло уступает место вопросу; после закрытия оно возвращается
          (stage снова становится board).
        */}
        {screen && screen.stage === 'board' && (
          <GameBoard
            categories={screen.board}
            answeredQuestions={new Set(screen.answered)}
            teams={uiTeams}
            onSelectQuestion={canControl ? (id) => send({ t: 'host:select', qId: id }) : undefined}
            roundLabel={`${screen.deckTitle} · Раунд ${screen.roundIndex + 1}`}
            roundIndex={screen.roundIndex}
          />
        )}

        {screen?.stage === 'question' && screen.question && (
          <QuestionView
            question={screen.question}
            modifier={screen.modifier}
            teams={screen.teams}
            buzzOrder={screen.buzzOrder}
            showAnswer={screen.answerVisible}
            audioNonce={screen.audioNonce}
            roundLabel={`${screen.deckTitle} · Раунд ${screen.roundIndex + 1}`}
            onReveal={canControl ? () => send({ t: screen.answerVisible ? 'host:hide' : 'host:reveal' }) : undefined}
            onRevealModifier={canControl ? () => send({ t: 'host:reveal-modifier' }) : undefined}
            onClose={canControl ? () => send({ t: 'host:close' }) : undefined}
          />
        )}

        {screen?.stage === 'final-themes' && (
          <FinalThemeSelection
            themes={screen.final.themes}
            themeIndices={screen.final.themeIndices}
            teams={screen.teams}
            turnTeamId={screen.final.turnTeamId}
            onEliminate={canControl ? (index) => send({ t: 'host:final-eliminate', index }) : undefined}
          />
        )}

        {screen?.stage === 'final-bets' && <FinalBetting teams={screen.teams} theme={screen.final.current?.theme} />}

        {(screen?.stage === 'final-question' || screen?.stage === 'final-answer') && screen.final.current && (
          <FinalQuestionView finalQ={screen.final.current} teams={screen.teams} audioNonce={screen.audioNonce} />
        )}

        {screen?.stage === 'results' && <GameOver room={screen} />}
      </div>

      {archiveButton}
      <ThemeCornerButton theme={theme} onSelect={selectTheme} />
      {errorToast}

      {/* QR modal during game */}
      {qrOpen && screen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onClick={() => setQrOpen(false)}>
          <div className="ny-card w-full max-w-md animate-slide-up p-6 text-center sm:p-8" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setQrOpen(false)}
              aria-label="Закрыть"
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-[var(--cream)]/60 hover:bg-white/10"
            ><X className="h-4 w-4" /></button>
            <h2 className="title-gold mb-1 px-8 text-2xl">Подключение команд</h2>
            <p className="mb-5 text-xs text-[var(--cream)]/60">Сканируйте камерой или введите код на телефоне</p>
            <div className="mb-4 inline-block rounded-2xl border-4 border-[var(--gold)]/70"><QRCode text={roomShareUrl(screen.code)} size={150} /></div>
            <div className="mb-4 text-4xl font-black tracking-[0.25em] text-[var(--gold-soft)]">{screen.code}</div>
            {screen.joinPassword && (
              <div className="mb-4 rounded-xl border border-[var(--gold)]/25 bg-[var(--surface)]/60 px-3 py-2 text-sm text-[var(--cream)]/70">
                Пароль для команд: <b className="ml-1 tracking-widest text-[var(--gold-soft)]">{screen.joinPassword}</b>
              </div>
            )}
            <div className="mb-5 flex items-center justify-center gap-2 text-xs text-[var(--cream)]/60">
              <Users className="h-4 w-4" />
              Подключено команд: {screen.teams.filter((t) => t.claimed).length} из 3
            </div>
            <button onClick={() => copyText(roomShareUrl(screen.code))} className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Ссылка скопирована!' : 'Скопировать ссылку для команд'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
