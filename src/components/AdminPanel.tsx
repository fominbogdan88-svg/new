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
import ScoreBoard from './ScoreBoard';
import UpdateButton from './UpdateButton';
import TeamManagement from './TeamManagement';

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
  const save = () => {
    if (!valid) return;
    onSaveAccess(cleanPassword(joinPassword), cleanPassword(adminPassword));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="min-h-screen px-3 pb-6 pt-12 sm:px-6">
      <div className="ny-card mx-auto w-full max-w-6xl p-4 sm:p-6">
        <div className="relative mb-5 flex items-start justify-between gap-3 pr-2">
          <div>
            <h2 className="title-gold text-2xl sm:text-3xl">{GAME_TITLE.toUpperCase()} · Админ-пульт</h2>
            <p className="mt-1 text-sm text-[#e8dcc8]/55">
              Комната {room.code} · {stageName[room.stage]} · раунд {room.roundIndex + 1}
            </p>
            <div className="mt-2">
              <UpdateButton compact serverVersion={room.gameVersion} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/5 text-[#e8dcc8]/60 hover:bg-white/10"
            aria-label="Выйти из админ-пульта"
            title="Выйти из админ-пульта"
          ><X className="h-5 w-5" /></button>
        </div>

        <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 rounded-2xl border border-[#c9a84c]/20 bg-[#0d2818]/35 p-4">
            <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[#e8dcc8]/65">Управление игрой</h3>

            {room.stage === 'lobby' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:start' })}
                  className="flex w-full items-center justify-center gap-2 btn-gold rounded-xl py-3 font-black"
                ><Play className="h-5 w-5" /> Начать игру</button>
                <p className="text-xs leading-relaxed text-[#e8dcc8]/40">
                  Откройте общий экран на ТВ, дождитесь команд и начинайте. Вопросы выбираются здесь или на общем экране с этого же ноутбука.
                </p>
                <div className="flex flex-col items-center gap-4 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-4 sm:flex-row">
                  <QRCode text={roomShareUrl(room.code)} size={120} />
                  <div className="min-w-0 space-y-1 text-sm text-[#e8dcc8]/70">
                    <div>Код комнаты: <b className="tracking-widest text-[#c9a84c]">{room.code}</b></div>
                    <div>Пароль для команд: <b className="tracking-widest text-[#c9a84c]">{access?.joinPassword}</b></div>
                    <div>Команд подключено: {room.teams.filter((team) => team.claimed).length} из 3</div>
                    <a href={roomShareUrl(room.code)} target="_blank" rel="noreferrer" className="block break-all text-[#c9a84c]/80 underline">{roomShareUrl(room.code)}</a>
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
                      className="flex h-8 items-center justify-center rounded-lg border border-[#c9a84c]/40 bg-gradient-to-br from-[#3d1216] to-[#1a0a0c] text-[11px] font-black text-[#f1d67f]"
                      style={{ fontFamily: 'var(--font-heading)' }}
                    >
                      Раунд {room.roundIndex + 1}
                    </div>
                    {Array.from({ length: Math.max(1, ...room.board.map((c) => c.questions.length)) }, (_, index) => (
                      <div
                        key={`admin-head-${index}`}
                        className="flex h-8 items-center justify-center rounded-lg border border-[#c9a84c]/40 bg-[#0d2818]/80 text-xs font-black tabular-nums text-[#f1d67f]"
                        style={{ fontFamily: 'var(--font-heading)' }}
                      >
                        {room.board.find((c) => c.questions[index])?.questions[index]?.value ?? ''}
                      </div>
                    ))}
                  </div>
                  {room.board.map((category, boardIndex) => (
                    <div
                      key={category.id || category.name}
                      className="grid items-stretch gap-2 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-2"
                      style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 3fr)' }}
                    >
                      <div className="flex min-w-0 items-stretch gap-1">
                        <div
                          className="flex min-h-9 min-w-0 flex-1 items-center justify-center rounded-lg border border-[#c9a84c]/35 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center text-xs font-black leading-tight text-[#fff1d6] sm:text-sm"
                          style={{ fontFamily: 'var(--font-heading)' }}
                        >
                          <span className="line-clamp-2 break-words" title={category.name}>{category.name}</span>
                        </div>
                        <div className="flex shrink-0 flex-col justify-center gap-1">
                          {([['up', '↑', 'Поднять тему выше', boardIndex - 1], ['down', '↓', 'Опустить тему ниже', boardIndex + 1]] as const).map(([key, glyph, title, otherIndex]) => {
                            const canSwap = !category.locked && otherIndex >= 0 && otherIndex < room.board.length && !room.board[otherIndex]?.locked;
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={!canSwap}
                                onClick={() => onAction({ t: 'host:swap-categories', first: boardIndex, second: otherIndex })}
                                title={category.locked ? 'Тема уже начата — менять нельзя' : title}
                                aria-label={category.locked ? 'Тема уже начата' : title}
                                className="flex h-4 w-6 items-center justify-center rounded border border-[#c9a84c]/35 bg-[#c9a84c]/10 text-[10px] font-black text-[#c9a84c] transition enabled:hover:bg-[#c9a84c]/25 disabled:cursor-default disabled:opacity-25"
                              >{glyph}</button>
                            );
                          })}
                        </div>
                      </div>
                      <div
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${Math.max(1, ...room.board.map((c) => c.questions.length))}, minmax(0, 1fr))` }}
                      >
                        {category.questions.map((item) => {
                          const answered = room.answered.includes(item.id);
                          if (answered) {
                            return (
                              <div key={item.id} aria-hidden="true" className="flex h-9 items-center justify-center rounded-lg border border-[#c9a84c]/10 bg-[#08200f]/50">
                                <span className="text-sm text-[#c9a84c]/25">—</span>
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
                                  className="absolute right-1 top-1 h-2 w-2 rounded-full border border-[#f1d67f]/80 bg-transparent"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="px-2 text-[11px] leading-relaxed text-[#e8dcc8]/35">
                  Кнопки ↑ ↓ у темы меняют её местами с соседней. Начатую тему (где уже открыли вопрос) менять нельзя.
                </p>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:next-round' })}
                  className="w-full rounded-xl border border-[#c9a84c]/35 bg-[#c9a84c]/15 py-3 font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                >{nextLabel} →</button>
              </div>
            )}

            {room.stage === 'question' && question && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-xs uppercase tracking-wider text-[#c9a84c]/70">{question.category} · {question.value ?? '?'} очк.</div>
                  {question.sourceModifier && question.modifierHidden ? (
                    <>
                      <p className="mt-2 text-lg font-black uppercase tracking-[0.2em] text-[#f1d67f]">❄ Модификатор</p>
                      <p className="mt-1 text-sm text-[#e8dcc8]/60">Текст модификатора откроется после нажатия кнопки командой.</p>
                      <button
                        type="button"
                        onClick={() => onAction({ t: 'host:reveal-modifier' })}
                        className="mt-3 rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                      >Раскрыть модификатор</button>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-lg leading-relaxed text-[#e8dcc8]">{question.question}</p>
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
                    className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                  >{room.answerVisible ? 'Скрыть ответ на табло' : 'Показать ответ на табло'}</button>
                  {question.audio && (
                    <button
                      type="button"
                      onClick={() => onAction({ t: 'host:replay-audio' })}
                      className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                    >🎵 Проиграть на экране</button>
                  )}
                </div>
                {room.buzzOrder.length > 0 && (
                  <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm">
                    <div className="font-bold text-red-300">
                      {firstBuzzer?.emoji} {firstBuzzer?.name} — первый на кнопке
                    </div>
                    {buzzerQueue && <div className="mt-1 text-xs text-[#e8dcc8]/50">Очередь: {buzzerQueue}</div>}
                  </div>
                )}
                <AnswerReview
                  teams={hostTeams}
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

            {room.stage === 'final-themes' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3 text-sm">
                  <div className="font-bold text-[#c9a84c]">В пуле: {room.final.remaining} · в базе: {room.final.bankSize}</div>
                  <div className="mt-1 text-[#e8dcc8]/65">
                    {finalTurnTeam ? `Ход: ${finalTurnTeam.emoji} ${finalTurnTeam.name}` : 'Ожидаем подключение команды'}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#e8dcc8]/45">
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
                        className="flex w-full items-center gap-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3 text-left text-[#e8dcc8] hover:border-[#c9a84c]"
                      >
                        <span className="font-black text-[#c9a84c]">{poolIndex + 1}</span>
                        <span className="flex-1">{theme}</span>
                        <span className="text-xs text-[#c9a84c]/60">Убрать →</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {room.stage === 'final-bets' && (
              <div className="space-y-3">
                <p className="text-sm text-[#e8dcc8]/65">
                  Осталась тема: <b className="text-[#c9a84c]">{finalTheme?.theme || '—'}</b>
                </p>
                <p className="text-sm text-[#e8dcc8]/55">Команды делают ставки со своих телефонов. Проверьте суммы:</p>
                {hostTeams.map((team) => (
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
                    className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c]"
                  >{room.answerVisible ? 'Скрыть ответ на табло' : 'Показать ответ на табло'}</button>
                  {finalTheme.audio && (
                    <button type="button" onClick={() => onAction({ t: 'host:replay-audio' })} className="rounded-lg border border-[#c9a84c]/35 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c]">🎵 Проиграть на экране</button>
                  )}
                </div>
                {room.stage === 'final-question' && (
                  <p className="text-center text-xs text-[#e8dcc8]/45">Оценить ответы можно после показа правильного.</p>
                )}
                <div className="space-y-2">
                  {hostTeams.map((team) => (
                    <div key={team.id} className="rounded-xl bg-[#0d2818]/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#e8dcc8]">{team.emoji} {team.name} · ставка {team.bet}</span>
                        <span className="text-xs text-[#e8dcc8]/45">{team.answer ? `«${team.answer}»` : 'ответ не отправлен'}</span>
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
                <p className="text-[#e8dcc8]/65">Игра завершена. Итоговые места и очки видны справа.</p>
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
            <TeamManagement teams={hostTeams} onAction={onAction} />

            <section className="rounded-2xl border border-[#c9a84c]/20 bg-[#0d2818]/45 p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-[#e8dcc8]/60">Общий экран (ТВ)</h3>
              <a href={screenShareUrl(room.code)} target="_blank" rel="noreferrer" className="btn-gold block rounded-xl py-3 text-center font-black">Открыть общий экран</a>
              <p className="mt-2 text-xs text-[#e8dcc8]/40">На другом устройстве: та же ссылка + пароль команд (только просмотр).</p>
            </section>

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
