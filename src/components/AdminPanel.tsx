import { useEffect, useState } from 'react';
import { Copy, Play, X } from 'lucide-react';
import { GAME_TITLE } from '../data/meta';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import { adminShareUrl, roomShareUrl, screenShareUrl } from '../lib/connection';
import MediaBlock from './MediaBlock';
import MediaManager from './MediaManager';
import QRCode from './QRCode';
import { toUiTeams, type RoomAccess, type RoomState } from '../types';
import AnswerReview from './AnswerReview';
import ModifierPanel from './ModifierPanel';
import ScoreBoard from './ScoreBoard';
import UpdateButton from './UpdateButton';
import TeamManagement from './TeamManagement';
import SeatOrderPanel from './SeatOrderPanel';

interface Props {
  room: RoomState;
  hostToken: string;
  access: RoomAccess | null;
  copied: boolean;
  onClose: () => void;
  onCopyAdmin: () => void;
  onSaveAccess: (joinPassword: string, adminPassword: string) => void;
  onAction: (message: object) => void;
  onScoreChange: (teamSlot: number, delta: number) => void;
  /** Открыть выбор оформления (та же панель, что у кнопки в углу). */
  onOpenTheme?: () => void;
  /** Открыть выбор архива тем раунда. */
  onOpenArchive?: () => void;
}

const cleanPassword = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

const stageName: Record<RoomState['stage'], string> = {
  lobby: 'Подготовка',
  board: 'Табло и выбор вопроса',
  question: 'Текущий вопрос',
  'final-themes': 'Отсев тем финала',
  'final-bets': 'Ставки команд',
  'final-question': 'Финальный вопрос',
  'final-answer': 'Проверка финала',
  results: 'Итоги игры',
};

export default function AdminPanel({
  room,
  hostToken,
  access,
  copied,
  onClose,
  onCopyAdmin,
  onSaveAccess,
  onAction,
  onScoreChange,
  onOpenTheme,
  onOpenArchive,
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
  const question = room.question;
  const finalTheme = room.final.current;
  const firstBuzzer = room.teams.find((team) => team.id === room.buzzOrder[0]);
  const buzzerQueue = room.buzzOrder.slice(1)
    .map((id) => room.teams.find((team) => team.id === id)?.name)
    .filter(Boolean)
    .join(' → ');
  const nextLabel = room.roundIndex < room.roundCount - 1
    ? `Перейти к раунду ${room.roundIndex + 2}`
    : 'Перейти к финалу';
  const hostTeams = fixedSlotOrder(room.teams);
  const finalTurnTeam = hostTeams.find((team) => team.id === room.final.turnTeamId) || null;
  const themeLabel = (room.themes || []).find((item) => item.id === room.theme)?.label || 'Ночь';
  const archiveCurrent = (room.archives || []).find((item) => String(item.id) === String(room.archiveMode));
  const archiveLabel = archiveCurrent?.label || 'Микс';
  const archiveLocked = room.stage !== 'board' && room.stage !== 'lobby';
  const save = () => {
    if (!valid) return;
    onSaveAccess(cleanPassword(joinPassword), cleanPassword(adminPassword));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="min-h-screen px-3 pb-24 pt-12 sm:px-6">
      <div className="ny-card mx-auto w-full max-w-6xl p-4 sm:p-6">
        <div className="relative mb-5 flex items-start justify-between gap-3 pr-2">
          <div>
            <h2 className="title-gold text-2xl sm:text-3xl">{GAME_TITLE.toUpperCase()} · Админ-пульт</h2>
            <p className="mt-1 text-sm text-[var(--cream)]/55">
              Комната {room.code} · {stageName[room.stage]} · раунд {room.roundIndex + 1}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <UpdateButton compact serverVersion={room.gameVersion} />
              <button
                type="button"
                onClick={onOpenTheme}
                data-admin-theme-button
                className="rounded-full border border-[var(--gold)]/35 bg-[var(--surface)]/80 px-3 py-1 text-[11px] font-bold text-[var(--gold)] hover:bg-[var(--surface-2)]"
                title="Оформление сайта: Ёлка, Лес или Ночь"
              >
                Оформление: {themeLabel}
              </button>
              <button
                type="button"
                onClick={onOpenArchive}
                data-admin-archive-button
                disabled={archiveLocked}
                className="rounded-full border border-[var(--gold)]/35 bg-[var(--surface)]/80 px-3 py-1 text-[11px] font-bold text-[var(--gold)] hover:bg-[var(--surface-2)] disabled:opacity-40"
                title={archiveLocked
                  ? 'Сменить архив можно на табло до первого вопроса раунда'
                  : 'Из какого архива брать темы раунда'}
              >
                Темы: {archiveLabel}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--cream)]/60 hover:bg-white/10"
            aria-label="Выйти из админ-пульта"
            title="Выйти из админ-пульта"
          ><X className="h-5 w-5" /></button>
        </div>

        <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/35 p-4">
            <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[var(--cream)]/65">Управление игрой</h3>

            {room.stage === 'lobby' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:start' })}
                  className="flex w-full items-center justify-center gap-2 btn-gold rounded-xl py-3 font-black"
                ><Play className="h-5 w-5" /> Начать игру</button>
                <p className="text-xs leading-relaxed text-[var(--cream)]/40">
                  Откройте общий экран на ТВ, дождитесь команд и начинайте. Вопросы выбираются здесь или на общем экране с этого же ноутбука.
                </p>
                <div className="flex flex-col items-center gap-4 rounded-xl border border-[var(--gold)]/20 bg-[var(--surface)]/60 p-4 sm:flex-row">
                  <QRCode text={roomShareUrl(room.code)} size={120} />
                  <div className="min-w-0 space-y-1 text-sm text-[var(--cream)]/70">
                    <div>Код комнаты: <b className="tracking-widest text-[var(--gold)]">{room.code}</b></div>
                    <div>Пароль для команд: <b className="tracking-widest text-[var(--gold)]">{access?.joinPassword}</b></div>
                    <div>Команд подключено: {room.teams.filter((team) => team.claimed).length} из 3</div>
                    <a href={roomShareUrl(room.code)} target="_blank" rel="noreferrer" className="block break-all text-[var(--gold)]/80 underline">{roomShareUrl(room.code)}</a>
                  </div>
                </div>
              </div>
            )}

            {/* Табло показываем только между вопросами: во время вопроса его заменяет вопрос. */}
            {room.stage === 'board' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  {/* верхняя строка как на стенном табло: угол + лестница номиналов */}
                  <div
                    className="grid items-center gap-2 px-2"
                    style={{ gridTemplateColumns: `minmax(0, 1.25fr) repeat(${Math.max(1, ...room.board.map((c) => c.questions.length))}, minmax(0, 1fr))` }}
                  >
                    <div
                      className="flex h-8 items-center justify-center rounded-lg border border-[var(--gold)]/40 bg-gradient-to-br from-[var(--plate-to)] to-[var(--plate-deep)] text-[11px] font-black text-[var(--gold-soft)]"
                      style={{ fontFamily: 'var(--font-heading)' }}
                    >
                      Раунд {room.roundIndex + 1}
                    </div>
                    {Array.from({ length: Math.max(1, ...room.board.map((c) => c.questions.length)) }, (_, index) => (
                      <div
                        key={`admin-head-${index}`}
                        className="flex h-8 items-center justify-center rounded-lg border border-[var(--gold)]/40 bg-[var(--surface)]/80 text-xs font-black tabular-nums text-[var(--gold-soft)]"
                        style={{ fontFamily: 'var(--font-heading)' }}
                      >
                        {room.board.find((c) => c.questions[index])?.questions[index]?.value ?? ''}
                      </div>
                    ))}
                  </div>
                  {room.board.map((category) => (
                    <div
                      key={category.id || category.name}
                      className="grid items-stretch gap-2 rounded-xl border border-[var(--gold)]/20 bg-[var(--surface)]/60 p-2"
                      style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 3fr)' }}
                    >
                      <div
                        className="flex min-h-9 min-w-0 items-center justify-center rounded-lg border border-[var(--gold)]/35 bg-gradient-to-b from-[var(--plate-from)]/90 to-[var(--plate-to)]/90 p-2 text-center text-xs font-black leading-tight text-[var(--plate-text)] sm:text-sm"
                        style={{ fontFamily: 'var(--font-heading)' }}
                      >
                        <span className="line-clamp-2 break-words" title={category.name}>{category.name}</span>
                      </div>
                      <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${Math.max(1, ...room.board.map((c) => c.questions.length))}, minmax(0, 1fr))` }}
                      >
                        {category.questions.map((item) => {
                          const answered = room.answered.includes(item.id);
                          if (answered) {
                            return (
                              <div key={item.id} aria-hidden="true" className="flex h-9 items-center justify-center rounded-lg border border-[var(--gold)]/10 bg-[var(--cell-done)]/50">
                                <span className="text-sm text-[var(--gold)]/25">—</span>
                              </div>
                            );
                          }
                          return (
                            <button
                              type="button"
                              key={item.id}
                              onClick={() => onAction({ t: 'host:select', qId: item.id })}
                              className="cell relative flex h-9 items-center justify-center rounded-lg py-2 text-sm font-black tabular-nums"
                              title={`Открыть вопрос ${item.value}`}
                              aria-label={`Вопрос ${item.value}`}
                            >
                              {item.value}
                              {item.sourceModifier && (
                                <span
                                  data-source-modifier="true"
                                  aria-hidden="true"
                                  title="Вопрос с модификатором из исходника"
                                  className="absolute right-1 top-1 h-2 w-2 rounded-full border border-[var(--gold-soft)]/80 bg-transparent"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:next-round' })}
                  className="w-full rounded-xl border border-[var(--gold)]/35 bg-[var(--gold)]/15 py-3 font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25"
                >{nextLabel} →</button>
              </div>
            )}

            {room.stage === 'question' && question && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-xs uppercase tracking-wider text-[var(--gold)]/70">{question.category} · {question.value ?? '?'} очк.</div>
                  {question.sourceModifier && question.modifierHidden ? (
                    <>
                      <p className="mt-2 text-lg font-black uppercase tracking-[0.2em] text-[var(--gold-soft)]">❄ Модификатор</p>
                      <p className="mt-1 text-sm text-[var(--cream)]/60">Текст модификатора откроется после нажатия кнопки командой.</p>
                      <button
                        type="button"
                        onClick={() => onAction({ t: 'host:reveal-modifier' })}
                        className="mt-3 rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25"
                      >Раскрыть модификатор</button>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-lg leading-relaxed text-[var(--cream)]">{question.question}</p>
                      <MediaBlock image={question.image} audio={question.audio} images={question.images} audios={question.audios} />
                    </>
                  )}
                </div>
                <div className="rounded-xl border border-green-500/30 bg-green-900/20 p-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-green-300">Правильный ответ</div>
                  <p className="mt-1 text-lg font-bold text-green-200">
                    {question.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${question.answer}`}
                  </p>
                  <MediaBlock
                    image={question.answerImage}
                    audio={question.answerAudio}
                    images={question.answerImages}
                    audios={question.answerAudios}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAction({ t: room.answerVisible ? 'host:hide' : 'host:reveal' })}
                    className="rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25"
                  >{room.answerVisible ? 'Скрыть ответ на табло' : 'Показать ответ на табло'}</button>
                  {question.audio && (
                    <button
                      type="button"
                      onClick={() => onAction({ t: 'host:replay-audio' })}
                      className="rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25"
                    >🎵 Проиграть на экране</button>
                  )}
                </div>
                {room.buzzOrder.length > 0 && (
                  <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm">
                    <div className="font-bold text-red-300">
                      {firstBuzzer?.emoji} {firstBuzzer?.name} — первый на кнопке
                    </div>
                    {buzzerQueue && <div className="mt-1 text-xs text-[var(--cream)]/50">Очередь: {buzzerQueue}</div>}
                  </div>
                )}
                {room.modifier && room.modifier.revealed !== false && room.modifier.questionId === question.id && (
                  <ModifierPanel
                    modifier={room.modifier}
                    teams={hostTeams}
                    seats={room.seats || []}
                    firstBuzzerId={room.buzzOrder[0] || null}
                    onApply={(payload) => onAction(payload)}
                  />
                )}
                <AnswerReview
                  teams={hostTeams}
                  questionValue={room.modifier?.kind === 'sign-flip' ? -question.value : question.value}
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
              <p className="text-sm text-[var(--cream)]/50">Текущий вопрос не найден. Закройте его и выберите другой.</p>
            )}

            {room.stage === 'final-themes' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--gold)]/20 bg-[var(--surface)]/60 p-3 text-sm">
                  <div className="font-bold text-[var(--gold)]">В пуле: {room.final.remaining} · в базе: {room.final.bankSize}</div>
                  <div className="mt-1 text-[var(--cream)]/65">
                    {finalTurnTeam ? `Ход: ${finalTurnTeam.emoji} ${finalTurnTeam.name}` : 'Ожидаем подключение команды'}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--cream)]/45">
                    Команды убирают темы со своих телефонов по очереди: 1 → 2 → 3. Кнопки ниже — запасной ход ведущего за текущую команду.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {room.final.themes.map((theme, poolIndex) => {
                    const index = room.final.themeIndices[poolIndex] ?? poolIndex;
                    return (
                      <button
                        type="button"
                        key={`${index}-${theme}`}
                        onClick={() => onAction({ t: 'host:final-eliminate', index })}
                        className="flex w-full items-center gap-3 rounded-xl border border-[var(--gold)]/20 bg-[var(--surface)]/60 p-3 text-left text-[var(--cream)] hover:border-[var(--gold)]"
                      >
                        <span className="font-black text-[var(--gold)]">{poolIndex + 1}</span>
                        <span className="flex-1">{theme}</span>
                        <span className="text-xs text-[var(--gold)]/60">Убрать →</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {room.stage === 'final-bets' && (
              <div className="space-y-3">
                <p className="text-sm text-[var(--cream)]/65">
                  Осталась тема: <b className="text-[var(--gold)]">{finalTheme?.theme || '—'}</b>
                </p>
                <p className="text-sm text-[var(--cream)]/55">Команды делают ставки со своих телефонов. Проверьте суммы:</p>
                {hostTeams.map((team) => (
                  <div key={team.id} className="flex items-center justify-between rounded-xl bg-[var(--surface)]/60 px-3 py-2">
                    <span className="text-[var(--cream)]">{team.emoji} {team.name}</span>
                    <span className="font-black text-[var(--gold)]">ставка {team.bet}</span>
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
                  <div className="text-xs uppercase tracking-wider text-[var(--gold)]/70">Финал · {finalTheme.theme}</div>
                  <p className="mt-2 text-lg leading-relaxed text-[var(--cream)]">{finalTheme.question}</p>
                  <MediaBlock image={finalTheme.image} audio={finalTheme.audio} images={finalTheme.images} audios={finalTheme.audios} />
                </div>
                <div className="rounded-xl border border-green-500/30 bg-green-900/20 p-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-green-300">Правильный ответ финала</div>
                  <p className="mt-1 text-lg font-bold text-green-200">
                    {finalTheme.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${finalTheme.answer}`}
                  </p>
                  <MediaBlock
                    image={finalTheme.answerImage}
                    audio={finalTheme.answerAudio}
                    images={finalTheme.answerImages}
                    audios={finalTheme.answerAudios}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAction({ t: room.answerVisible ? 'host:final-hide' : 'host:final-reveal' })}
                    className="rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)]"
                  >{room.answerVisible ? 'Скрыть ответ на табло' : 'Показать ответ на табло'}</button>
                  {finalTheme.audio && (
                    <button type="button" onClick={() => onAction({ t: 'host:replay-audio' })} className="rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)]">🎵 Проиграть на экране</button>
                  )}
                </div>
                {room.stage === 'final-question' && (
                  <p className="text-center text-xs text-[var(--cream)]/45">Оценить ответы можно после показа правильного.</p>
                )}
                <div className="space-y-2">
                  {hostTeams.map((team) => (
                    <div key={team.id} className="rounded-xl bg-[var(--surface)]/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[var(--cream)]">{team.emoji} {team.name} · ставка {team.bet}</span>
                        <span className="text-xs text-[var(--cream)]/45">{team.answer ? `«${team.answer}»` : 'ответ не отправлен'}</span>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={room.stage !== 'final-answer'}
                          onClick={() => onAction({ t: 'host:final-verdict', teamId: team.id, verdict: team.finalVerdict === 'wrong' ? null : 'wrong' })}
                          className={`rounded-lg px-3 py-1.5 text-sm font-bold disabled:opacity-30 ${team.finalVerdict === 'wrong' ? 'bg-red-600 text-white' : 'bg-red-500/10 text-red-300'}`}
                        >Неверно</button>
                        <button
                          type="button"
                          disabled={room.stage !== 'final-answer'}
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
                <p className="text-[var(--cream)]/65">Игра завершена. Итоговые места и очки видны справа.</p>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:restart' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Начать новую игру</button>
              </div>
            )}

            <MediaManager
              code={room.code}
              hostToken={hostToken}
              items={room.mediaList || []}
              currentKey={room.stage === 'question' ? room.currentId : room.finalThemeIndex !== null ? `final-${room.deckId}-${room.finalThemeIndex}` : null}
              onAction={onAction}
            />
          </section>

          <aside className="min-w-0 space-y-4">
            <ScoreBoard
              teams={toUiTeams(room)}
              onScoreChange={onScoreChange}
              sharedAmount
            />
            <SeatOrderPanel
              teams={hostTeams}
              seats={room.seats || []}
              editable={room.stage === 'lobby' || room.stage === 'board'}
              onAction={onAction}
            />
            <TeamManagement teams={hostTeams} onAction={onAction} />

            <section className="rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/45 p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[var(--cream)]/60">Общий экран (ТВ)</h3>
              <a href={screenShareUrl(room.code)} target="_blank" rel="noreferrer" className="btn-gold block rounded-xl py-3 text-center font-black">Открыть общий экран</a>
              <p className="mt-2 text-xs text-[var(--cream)]/40">На другом устройстве: та же ссылка + пароль команд (только просмотр).</p>
            </section>

            <section className="rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/45 p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[var(--cream)]/60">Ссылка админ-пульта</h3>
              <a
                href={adminShareUrl(room.code)}
                target="_blank"
                rel="noreferrer"
                className="block break-all text-sm text-[var(--gold)]/80 underline"
              >{adminShareUrl(room.code)}</a>
              <button
                type="button"
                onClick={onCopyAdmin}
                className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--gold)]/30 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25"
              ><Copy className="h-4 w-4" />{copied ? 'Ссылка скопирована' : 'Скопировать ссылку админа'}</button>
            </section>

            <section className="rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/45 p-4">
              <h3 className="mb-1 text-sm font-bold uppercase tracking-wider text-[var(--cream)]/60">Пароли доступа</h3>
              <p className="mb-3 text-xs text-[var(--cream)]/40">Пароли не попадают в QR-код и не показываются командам.</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <label className="text-xs text-[var(--cream)]/55">
                  <span className="mb-1 block">Пароль команд</span>
                  <input
                    value={joinPassword}
                    onChange={(event) => setJoinPassword(cleanPassword(event.target.value))}
                    maxLength={12}
                    className="w-full rounded-lg border border-[var(--gold)]/30 bg-[var(--surface)] px-3 py-2 font-bold tracking-widest text-[var(--gold)]"
                  />
                </label>
                <label className="text-xs text-[var(--cream)]/55">
                  <span className="mb-1 block">Пароль админа</span>
                  <input
                    value={adminPassword}
                    onChange={(event) => setAdminPassword(cleanPassword(event.target.value))}
                    maxLength={12}
                    className="w-full rounded-lg border border-[var(--gold)]/30 bg-[var(--surface)] px-3 py-2 font-bold tracking-widest text-[var(--gold)]"
                  />
                </label>
              </div>
              {!valid && <p className="mt-2 text-xs text-red-300">Нужны два разных пароля длиной минимум 4 символа.</p>}
              <button
                type="button"
                onClick={save}
                disabled={!valid}
                className="mt-3 rounded-lg bg-[var(--gold)] px-5 py-2 font-bold text-[var(--surface-2)] disabled:opacity-30"
              >{saved ? '✓ Сохранено' : 'Сохранить пароли'}</button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
