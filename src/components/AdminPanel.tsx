import { useEffect, useState } from 'react';
import { Copy, Play, X } from 'lucide-react';
import { GAME_TITLE } from '../data/meta';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import { modifiersForRound } from '../shared/modifiers.mjs';
import { adminShareUrl, roomShareUrl, screenShareUrl } from '../lib/connection';
import MediaBlock from './MediaBlock';
import MediaManager from './MediaManager';
import QRCode from './QRCode';
import { toUiTeams, type RoomAccess, type RoomState } from '../types';
import AnswerReview from './AnswerReview';
import ModifierPanel from './ModifierPanel';
import EventPanel from './EventPanel';
import ScoreBoard from './ScoreBoard';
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

const modifierDotClasses: Record<string, string> = {
  immunity: 'bg-blue-400',
  gift: 'bg-pink-400',
  ask_points: 'bg-violet-400',
  auction: 'bg-orange-400',
  plus_minus: 'bg-emerald-400',
  gifts: 'bg-yellow-300',
};
const modifierDotClass = (id: string) => modifierDotClasses[id] || 'bg-[#f1d67f]';

const stageName: Record<RoomState['stage'], string> = {
  lobby: 'Подготовка',
  board: 'Табло и выбор вопроса',
  question: 'Текущий вопрос',
  event: 'Отдельное событие',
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

            {room.stage === 'board' && (
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {room.board.map((category) => (
                    <div key={category.id || category.name} className="rounded-xl border border-[#c9a84c]/15 bg-[#0d2818]/60 p-2">
                      <div className="mb-2 text-center text-xs font-bold text-[#e8dcc8]">{category.name}</div>
                      <div
                        className="grid gap-1"
                        style={{ gridTemplateColumns: `repeat(${category.questions.length > 5 ? 3 : Math.max(1, category.questions.length)}, minmax(0, 1fr))` }}
                      >
                        {category.questions.map((item) => {
                          const answered = room.answered.includes(item.id);
                          return (
                            <button
                              type="button"
                              key={item.id}
                              disabled={answered}
                              onClick={() => onAction({ t: 'host:select', qId: item.id })}
                              className={`relative rounded-lg py-2 text-sm font-black ${answered ? 'bg-white/5 text-[#e8dcc8]/20' : 'bg-[#c9a84c]/15 text-[#c9a84c] hover:bg-[#c9a84c]/30'}`}
                              title={`${answered ? 'Вопрос уже завершён' : `Открыть вопрос ${item.value ?? '?'}`}${item.modifier ? ` · ${item.modifier.emoji} ${item.modifier.name}` : ''}`}
                              aria-label={`${answered ? 'Сыгранный вопрос' : `Вопрос ${item.value ?? '?'}`}${item.modifier ? `, модификатор ${item.modifier.name}` : ''}`}
                            >
                              {answered ? '✓' : item.value ?? '?'}
                              {item.modifier && (
                                <span
                                  data-modifier={item.modifier.id}
                                  aria-hidden="true"
                                  className={`absolute right-1 top-1 h-2 w-2 rounded-full shadow-[0_0_6px_#c9a84c] ${modifierDotClass(item.modifier.id)}`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-[#e8dcc8]/45">
                  В комнате ровно шесть модифицированных вопросов — по одному для каждого модификатора. Остальные вопросы обычные. Точка обозначает модификатор; название видно при наведении.
                </p>
                <div className="flex flex-wrap gap-2" aria-label="Расшифровка точек модификаторов">
                  {modifiersForRound(room.roundIndex).map((modifier) => (
                    <span key={modifier.id} className="inline-flex items-center gap-1.5 rounded-full border border-[#c9a84c]/20 bg-[#0d2818]/60 px-2 py-1 text-[11px] text-[#e8dcc8]/70">
                      <span className={`h-2 w-2 rounded-full ${modifierDotClass(modifier.id)}`} aria-hidden="true" />
                      {modifier.emoji} {modifier.name}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:next-round' })}
                  className="w-full rounded-xl border border-[#c9a84c]/35 bg-[#c9a84c]/15 py-3 font-bold text-[#c9a84c] hover:bg-[#c9a84c]/25"
                >{nextLabel} →</button>
              </div>
            )}

            {room.stage === 'event' && room.event && (
              <div className="space-y-4">
                <EventPanel
                  teams={room.teams}
                  event={room.event}
                  onClose={() => onAction({ t: 'host:close-event' })}
                />
              </div>
            )}

            {room.stage === 'question' && question?.modifierOnly && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-4 text-center">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#c9a84c]/70">
                    Модификатор замещает обычный вопрос
                  </div>
                  <p className="mt-2 text-sm text-[#e8dcc8]/65">
                    Текст, ответ и медиа обычного вопроса не открываются.
                  </p>
                </div>
                <ModifierPanel
                  key={`question-${room.currentId}`}
                  teams={room.teams}
                  modifier={room.modifier}
                  onResolveAskPoints={(decision, amount) => onAction({ t: 'host:ask-points', decision, amount })}
                />
                {room.buzzOrder.length > 0 && (
                  <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-center text-sm">
                    <div className="font-bold text-red-300">
                      {firstBuzzer?.emoji} {firstBuzzer?.name} — первый на кнопке
                    </div>
                    {buzzerQueue && <div className="mt-1 text-xs text-[#e8dcc8]/50">Очередь: {buzzerQueue}</div>}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:close' })}
                  className="w-full btn-gold rounded-xl py-3 font-black"
                >Закрыть модификатор → табло</button>
              </div>
            )}

            {room.stage === 'question' && question && !question.modifierOnly && (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-xs uppercase tracking-wider text-[#c9a84c]/70">{question.category} · {question.value ?? '?'} очк.</div>
                  <p className="mt-2 text-lg leading-relaxed text-[#e8dcc8]">{question.question}</p>
                  <MediaBlock image={question.image} audio={question.audio} images={question.images} audios={question.audios} />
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
                  modifier={room.modifier}
                  roundModifier={room.roundModifier}
                  immunityTeamId={room.immunityTeamId}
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
