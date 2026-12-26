import { useEffect, useState } from 'react';
import { Copy, Play, X } from 'lucide-react';
import { DECK_LIST, categoryOf, findQuestion } from '../data';
import { adminShareUrl } from '../lib/connection';
import { toUiTeams, type Deck, type ModifierConfig, type RoomAccess, type RoomState } from '../types';
import AnswerReview from './AnswerReview';
import ModifierPanel from './ModifierPanel';
import ScoreBoard from './ScoreBoard';
import TeamManagement from './TeamManagement';

interface Props {
  room: RoomState;
  deck: Deck | null;
  access: RoomAccess | null;
  copied: boolean;
  standalone?: boolean;
  onClose: () => void;
  onCopyAdmin: () => void;
  onSaveAccess: (joinPassword: string, adminPassword: string) => void;
  onAction: (message: object) => void;
  onScoreChange: (teamSlot: number, delta: number) => void;
}

const cleanPassword = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

const stageName: Record<RoomState['stage'], string> = {
  lobby: 'Подготовка',
  board: 'Табло и выбор вопроса',
  question: 'Текущий вопрос',
  'final-themes': 'Выбор темы финала',
  'final-bets': 'Ставки команд',
  'final-question': 'Финальный вопрос',
  'final-answer': 'Проверка финала',
  results: 'Итоги игры',
};

export default function AdminPanel({
  room,
  deck,
  access,
  copied,
  standalone = false,
  onClose,
  onCopyAdmin,
  onSaveAccess,
  onAction,
  onScoreChange,
}: Props) {
  const [joinPassword, setJoinPassword] = useState(access?.joinPassword || '');
  const [adminPassword, setAdminPassword] = useState(access?.adminPassword || '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setJoinPassword(access?.joinPassword || '');
    setAdminPassword(access?.adminPassword || '');
  }, [access?.joinPassword, access?.adminPassword]);

  const valid = cleanPassword(joinPassword).length >= 4 && cleanPassword(adminPassword).length >= 4 &&
    cleanPassword(joinPassword) !== cleanPassword(adminPassword);
  const round = deck?.rounds[room.roundIndex] || null;
  const question = deck ? findQuestion(deck, room.currentId) : null;
  const finalTheme = deck && room.finalThemeIndex !== null ? deck.final.themes[room.finalThemeIndex] : null;
  const modifierDisabled = room.buzzOrder.length > 0 || room.teams.some((team) => team.verdict) || Boolean(room.modifier?.applied);
  const firstBuzzer = room.teams.find((team) => team.id === room.buzzOrder[0]);
  const buzzerQueue = room.buzzOrder.slice(1)
    .map((id) => room.teams.find((team) => team.id === id)?.name)
    .filter(Boolean)
    .join(' → ');
  const nextLabel = !deck || !room
    ? ''
    : room.roundIndex < deck.rounds.length - 1
      ? `Перейти к раунду ${room.roundIndex + 2}`
      : 'Перейти к финалу';

  const save = () => {
    if (!valid) return;
    onSaveAccess(cleanPassword(joinPassword), cleanPassword(adminPassword));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const panelClass = standalone
    ? 'ny-card mx-auto w-full max-w-6xl p-4 sm:p-6'
    : 'ny-card max-h-[95vh] w-full max-w-6xl overflow-y-auto p-5 sm:p-7';

  return (
    <div className={standalone
      ? 'min-h-screen px-3 pb-6 pt-12 sm:px-6'
      : 'fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4'}>
      <div className={panelClass}>
        <div className="relative mb-5 flex items-start justify-between gap-3 pr-2">
          <div>
            <h2 className="title-gold text-2xl sm:text-3xl">СВОЯ ИГРА · Админ-пульт</h2>
            <p className="mt-1 text-sm text-[#e8dcc8]/55">
              Комната {room.code} · {stageName[room.stage]} · раунд {room.roundIndex + 1}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-[#e8dcc8]/60 hover:bg-white/10"
            aria-label={standalone ? 'Вернуться на табло' : 'Закрыть админ-панель'}
            title={standalone ? 'Вернуться на табло' : 'Закрыть'}
          ><X className="h-5 w-5" /></button>
        </div>

        <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 rounded-2xl border border-[#c9a84c]/20 bg-[#0d2818]/35 p-4">
            <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#e8dcc8]/65">Управление игрой</h3>

            {room.stage === 'lobby' && (
              <div className="space-y-4">
                <label className="block text-xs text-[#e8dcc8]/55">
                  <span className="mb-1 block">Колода вопросов</span>
                  <select
                    value={room.deckId}
                    onChange={(event) => onAction({ t: 'host:set-deck', deckId: event.target.value })}
                    className="w-full rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-3 py-2 text-sm text-[#e8dcc8]"
                  >
                    {DECK_LIST.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:start' })}
                  className="flex w-full items-center justify-center gap-2 btn-gold rounded-xl py-3 font-black"
                ><Play className="h-5 w-5" /> Начать игру</button>
                <p className="text-xs leading-relaxed text-[#e8dcc8]/40">
                  После запуска выберите вопрос на табло. Команды подключаются на телефонах по коду и паролю.
                </p>
              </div>
            )}

            {room.stage === 'board' && round && (
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {round.categories.map((category) => (
                    <div key={category.name} className="rounded-xl border border-[#c9a84c]/15 bg-[#0d2818]/60 p-2">
                      <div className="mb-2 text-center text-xs font-bold text-[#e8dcc8]">{category.name}</div>
                      <div className="grid grid-cols-5 gap-1">
                        {category.questions.map((item) => {
                          const answered = room.answered.includes(item.id);
                          return (
                            <button
                              type="button"
                              key={item.id}
                              disabled={answered}
                              onClick={() => onAction({ t: 'host:select', qId: item.id })}
                              className={`rounded-lg py-2 text-sm font-black ${answered ? 'bg-white/5 text-[#e8dcc8]/20' : 'bg-[#c9a84c]/15 text-[#c9a84c] hover:bg-[#c9a84c]/30'}`}
                              title={answered ? 'Вопрос уже завершён' : `Открыть вопрос ${item.value}`}
                            >{answered ? '✓' : item.value}</button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:next-round' })}
                  className="w-full rounded-xl border border-[#c9a84c]/35 bg-[#c9a84c]/15 py-3 font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                >{nextLabel} →</button>
              </div>
            )}

            {room.stage === 'question' && question && deck && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-xs uppercase tracking-wider text-[#c9a84c]/70">{categoryOf(deck, question.id)} · {question.value} очк.</div>
                  <p className="mt-2 text-lg leading-relaxed text-[#e8dcc8]">{question.question}</p>
                </div>
                <div className="rounded-xl border border-green-500/30 bg-green-900/20 p-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-green-300">Правильный ответ</div>
                  <p className="mt-1 text-lg font-bold text-green-200">✨ {question.answer}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAction({ t: room.answerVisible ? 'host:hide' : 'host:reveal' })}
                    className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                  >{room.answerVisible ? 'Скрыть ответ на табло' : 'Показать ответ на табло'}</button>
                </div>
                {room.buzzOrder.length > 0 && (
                  <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm">
                    <div className="font-bold text-red-300">
                      {firstBuzzer?.emoji} {firstBuzzer?.name} — первый на кнопке
                    </div>
                    {buzzerQueue && <div className="mt-1 text-xs text-[#e8dcc8]/50">Очередь: {buzzerQueue}</div>}
                  </div>
                )}
                <ModifierPanel
                  teams={room.teams}
                  roundIndex={room.roundIndex}
                  modifier={room.modifier}
                  questionValue={question.value}
                  disabled={modifierDisabled}
                  onApply={(id: string, config: ModifierConfig) => onAction({ t: 'host:modifier', id, ...config })}
                />
                <AnswerReview
                  teams={room.teams}
                  modifier={room.modifier}
                  questionValue={question.value}
                  onVerdict={(teamId, verdict) => onAction({ t: 'host:verdict', teamId, verdict })}
                />
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:close' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Закрыть вопрос → табло</button>
              </div>
            )}

            {room.stage === 'question' && !question && (
              <p className="text-sm text-[#e8dcc8]/50">Текущий вопрос не найден. Закройте его и выберите другой.</p>
            )}

            {room.stage === 'final-themes' && deck && (
              <div className="space-y-2">
                <p className="mb-3 text-sm text-[#e8dcc8]/55">Выберите тему финального вопроса:</p>
                {deck.final.themes.map((theme, index) => (
                  <button
                    type="button"
                    key={theme.theme}
                    onClick={() => onAction({ t: 'host:final-theme', index })}
                    className="flex w-full items-center gap-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3 text-left text-[#e8dcc8] hover:border-[#c9a84c]"
                  ><span className="font-black text-[#c9a84c]">{index + 1}</span><span>{theme.theme}</span></button>
                ))}
              </div>
            )}

            {room.stage === 'final-bets' && (
              <div className="space-y-3">
                <p className="text-sm text-[#e8dcc8]/55">Команды делают ставки со своих телефонов. Проверьте суммы:</p>
                {room.teams.map((team) => (
                  <div key={team.id} className="flex items-center justify-between rounded-xl bg-[#0d2818]/60 px-3 py-2">
                    <span className="text-[#e8dcc8]">{team.emoji} {team.name}</span>
                    <span className="font-black text-[#c9a84c]">ставка {team.bet}</span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:final-open' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Открыть финальный вопрос</button>
              </div>
            )}

            {(room.stage === 'final-question' || room.stage === 'final-answer') && finalTheme && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-[#c9a84c]/70">Финал · {finalTheme.theme}</div>
                  <p className="mt-2 text-lg leading-relaxed text-[#e8dcc8]">{finalTheme.question}</p>
                </div>
                <div className="rounded-xl border border-green-500/30 bg-green-900/20 p-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-green-300">Правильный ответ финала</div>
                  <p className="mt-1 text-lg font-bold text-green-200">✨ {finalTheme.answer}</p>
                </div>
                {room.stage === 'final-question' ? (
                  <button
                    type="button"
                    onClick={() => onAction({ t: 'host:final-reveal' })}
                    className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c]"
                  >Показать ответ на табло</button>
                ) : (
                  <p className="text-center text-sm text-green-300">Ответ открыт на табло</p>
                )}
                <div className="space-y-2">
                  {room.teams.map((team) => (
                    <div key={team.id} className="rounded-xl bg-[#0d2818]/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#e8dcc8]">{team.emoji} {team.name} · ставка {team.bet}</span>
                        <span className="text-xs text-[#e8dcc8]/45">{team.answer ? `«${team.answer}»` : 'ответ не отправлен'}</span>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => onAction({ t: 'host:final-verdict', teamId: team.id, verdict: team.finalVerdict === 'wrong' ? null : 'wrong' })}
                          className={`rounded-lg px-3 py-1.5 text-sm font-bold disabled:opacity-30 ${team.finalVerdict === 'wrong' ? 'bg-red-600 text-white' : 'bg-red-500/10 text-red-300'}`}
                        >Неверно</button>
                        <button
                          type="button"
                          onClick={() => onAction({ t: 'host:final-verdict', teamId: team.id, verdict: team.finalVerdict === 'correct' ? null : 'correct' })}
                          className={`rounded-lg px-3 py-1.5 text-sm font-bold disabled:opacity-30 ${team.finalVerdict === 'correct' ? 'bg-green-600 text-white' : 'bg-green-500/10 text-green-300'}`}
                        >Верно</button>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:finish' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Подвести итоги</button>
              </div>
            )}

            {room.stage === 'results' && (
              <div className="space-y-3">
                <p className="text-[#e8dcc8]/65">Игра завершена. Итоговые места и очки видны справа.</p>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:restart' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Начать новую игру</button>
              </div>
            )}
          </section>

          <aside className="min-w-0 space-y-4">
            <ScoreBoard
              teams={toUiTeams(room)}
              onScoreChange={onScoreChange}
              sharedAmount
            />
            <TeamManagement teams={room.teams} onAction={onAction} />

            <section className="rounded-2xl border border-[#c9a84c]/20 bg-[#0d2818]/45 p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[#e8dcc8]/60">Ссылка админ-пульта</h3>
              <a
                href={adminShareUrl(room.code)}
                target="_blank"
                rel="noreferrer"
                className="block break-all text-sm text-[#c9a84c]/80 underline"
              >{adminShareUrl(room.code)}</a>
              <button
                type="button"
                onClick={onCopyAdmin}
                className="mt-3 flex items-center gap-2 rounded-lg border border-[#c9a84c]/30 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
              ><Copy className="h-4 w-4" />{copied ? 'Ссылка скопирована' : 'Скопировать ссылку админа'}</button>
            </section>

            <section className="rounded-2xl border border-[#c9a84c]/20 bg-[#0d2818]/45 p-4">
              <h3 className="mb-1 text-sm font-bold uppercase tracking-wider text-[#e8dcc8]/60">Пароли доступа</h3>
              <p className="mb-3 text-xs text-[#e8dcc8]/40">Пароли не попадают в QR-код и не показываются командам.</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <label className="text-xs text-[#e8dcc8]/55">
                  <span className="mb-1 block">Пароль команд</span>
                  <input
                    value={joinPassword}
                    onChange={(event) => setJoinPassword(cleanPassword(event.target.value))}
                    maxLength={12}
                    className="w-full rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-3 py-2 font-bold tracking-widest text-[#c9a84c]"
                  />
                </label>
                <label className="text-xs text-[#e8dcc8]/55">
                  <span className="mb-1 block">Пароль админа</span>
                  <input
                    value={adminPassword}
                    onChange={(event) => setAdminPassword(cleanPassword(event.target.value))}
                    maxLength={12}
                    className="w-full rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-3 py-2 font-bold tracking-widest text-[#c9a84c]"
                  />
                </label>
              </div>
              {!valid && <p className="mt-2 text-xs text-red-300">Нужны два разных пароля длиной минимум 4 символа.</p>}
              <button
                type="button"
                onClick={save}
                disabled={!valid}
                className="mt-3 rounded-lg bg-[#c9a84c] px-5 py-2 font-bold text-[#1a3a2a] disabled:opacity-30"
              >{saved ? '✓ Сохранено' : 'Сохранить пароли'}</button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
