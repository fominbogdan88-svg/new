import { Eye, EyeOff, X, Zap } from 'lucide-react';
import type { ModifierState, RoomQuestion, RoomTeam } from '../types';
import MediaBlock from './MediaBlock';

interface Props {
  question: RoomQuestion;
  /** Механика модификатора: на общем экране показываем её правило. */
  modifier?: ModifierState | null;
  teams: RoomTeam[];
  buzzOrder: string[];
  showAnswer: boolean;
  audioNonce: number;
  roundLabel: string;
  /** Только авторизованный ведущий может показать или скрыть ответ. */
  onReveal?: () => void;
  /** Только ведущий: раскрыть карточку-модификатор. */
  onRevealModifier?: () => void;
  /** Только на устройстве ведущего: крестик «закрыть вопрос». */
  onClose?: () => void;
}

function BuzzerPriority({ teams, buzzOrder }: { teams: RoomTeam[]; buzzOrder: string[] }) {
  const firstBuzzer = teams.find((team) => team.id === buzzOrder[0]);
  if (!buzzOrder.length) return null;
  return (
    <div className="mb-4 rounded-2xl bg-gradient-to-r from-red-500/15 to-orange-500/10 border border-red-400/30 px-4 py-3 text-center animate-slide-up">
      <div className="inline-flex items-center gap-2 text-red-300 font-black text-lg">
        <Zap className="w-5 h-5 fill-current" />
        {firstBuzzer?.emoji} {firstBuzzer?.name} — ПЕРВЫЙ НА КНОПКЕ!
      </div>
      {buzzOrder.length > 1 && (
        <div className="text-[var(--cream)]/45 text-xs mt-1">
          Очередь: {buzzOrder.slice(1).map((id) => teams.find((team) => team.id === id)?.name).join(' → ')}
        </div>
      )}
    </div>
  );
}

/**
 * Экран вопроса вместо табло: пока идёт ответ на вопрос, табло скрыто,
 * а после закрытия вопроса возвращается доска (stage снова 'board').
 * Оформление — то же новогоднее: зелёно-золотая карточка, золотой заголовок.
 */
export default function QuestionView({
  question, modifier, teams, buzzOrder, showAnswer, audioNonce, roundLabel, onReveal, onRevealModifier, onClose,
}: Props) {
  const modifierHidden = Boolean(question.sourceModifier && question.modifierHidden);
  return (
    <div className="flex flex-col px-3 pb-6 md:px-6" style={{ minHeight: 'calc(100dvh - var(--bar, 0px))' }}>
      <div className="mb-4 mt-2 flex items-start justify-between gap-3">
        <div className="mx-auto text-center">
          <h1 className="title-gold text-xl md:text-3xl">{roundLabel}</h1>
          <p className="mt-1 text-xs text-[var(--cream)]/55">Вопрос открыт · табло вернётся после закрытия вопроса</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть вопрос и вернуться к табло"
            title="Закрыть вопрос и вернуться к табло"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--gold)]/30 bg-white/5 text-[var(--cream)]/60 transition hover:bg-white/10 hover:text-[var(--cream)]"
          ><X className="h-5 w-5" /></button>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">
        <div className="ny-card animate-slide-up p-4 sm:p-7">
          <div className="mb-4 text-center">
            <span className="inline-block px-4 py-1 rounded-full bg-[var(--gold)]/10 border border-[var(--gold)]/20 text-[var(--gold)]/80 text-sm uppercase tracking-wider mb-2">
              {question.category}
            </span>
            <div className="relative inline-block">
              <div
                className="text-[var(--gold)] text-5xl sm:text-7xl font-black animate-pop-in tabular-nums"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >{question.value}</div>
              {question.sourceModifier && (
                <span
                  data-source-modifier="true"
                  aria-hidden="true"
                  title="Вопрос с модификатором из исходника"
                  className="absolute -right-5 top-1 h-3 w-3 rounded-full border border-[var(--cream)]/80 bg-transparent"
                />
              )}
            </div>
            <div className="divider text-lg">❄</div>
          </div>

          <div className="relative mb-4 rounded-2xl border border-[var(--gold)]/30 bg-[var(--surface)]/75 p-4 sm:p-7">
            {modifierHidden ? (
              <p className="text-balance text-center text-xl font-black uppercase tracking-[0.2em] text-[var(--gold-soft)] sm:text-3xl">
                ❄ Модификатор
              </p>
            ) : (
              <p className="text-balance text-center text-xl leading-relaxed text-[var(--question-text)] sm:text-3xl">
                {question.question}
              </p>
            )}
            {!modifierHidden && (
              <MediaBlock image={question.image} audio={question.audio} images={question.images} audios={question.audios} autoPlay replayKey={audioNonce} />
            )}
          </div>

          {modifier && !modifierHidden && modifier.revealed !== false && (
            <div
              data-modifier-rule
              className="relative mb-4 rounded-2xl border border-[var(--gold)]/35 bg-gradient-to-r from-[var(--gold)]/15 to-transparent p-3 text-center sm:p-4"
            >
              <div className="text-[10px] font-black uppercase tracking-[0.25em] text-[var(--gold)]/70">
                Модификатор · {modifier.title}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-[var(--cream)]/80 sm:text-base">{modifier.rule}</p>
              {modifier.resolved && modifier.result && (
                <p className="mt-2 text-sm font-bold text-[var(--gold-soft)]">✓ {modifier.result.text}</p>
              )}
            </div>
          )}

          {modifierHidden && onRevealModifier && (
            <div className="relative mb-4 text-center">
              <button
                type="button"
                onClick={onRevealModifier}
                className="btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold"
              >
                Раскрыть модификатор
              </button>
            </div>
          )}

          {!showAnswer && <BuzzerPriority teams={teams} buzzOrder={buzzOrder} />}

          {onReveal && (
            <div className="relative mb-4 text-center">
              <button
                type="button"
                onClick={onReveal}
                className="btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold"
              >
                {showAnswer ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                {showAnswer ? 'Скрыть ответ' : 'Показать ответ'}
              </button>
            </div>
          )}

          {showAnswer && (question.answer || question.answerMissing) && (
            <div className="relative animate-slide-up rounded-2xl border-2 border-[var(--gold-soft)]/60 bg-gradient-to-r from-[var(--gold)]/20 to-[var(--gold-deep)]/10 p-4 text-center sm:p-5">
              <p className="text-xs uppercase tracking-widest text-[var(--cream)]/55">Правильный ответ</p>
              <p className="mt-1 text-2xl font-bold text-[var(--gold-soft)] sm:text-3xl">
                {question.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${question.answer}`}
              </p>
              <MediaBlock
                image={question.answerImage}
                audio={question.answerAudio}
                images={question.answerImages}
                audios={question.answerAudios}
              />
            </div>
          )}

          {onClose && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-5 py-2.5 text-sm font-bold text-[var(--gold)] transition hover:bg-[var(--gold)]/25"
              >Закрыть вопрос → вернуть табло</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
