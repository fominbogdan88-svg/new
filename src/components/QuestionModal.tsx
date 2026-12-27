import { Eye, EyeOff, X, Zap } from 'lucide-react';
import type { RoomModifier, RoomQuestion, RoomTeam } from '../types';
import MediaBlock from './MediaBlock';

interface Props {
  question: RoomQuestion;
  teams: RoomTeam[];
  buzzOrder: string[];
  showAnswer: boolean;
  modifier: RoomModifier | null;
  roundModifier?: RoomModifier | null;
  audioNonce: number;
  /** Только авторизованный ведущий может показать или скрыть ответ. */
  onReveal?: () => void;
  /** Только на устройстве ведущего: крестик «закрыть вопрос». */
  onClose?: () => void;
}

/** Общий экран: вопрос и надпись модификатора; вердикты — в админ-пульте. */
export default function QuestionModal({
  question, teams, buzzOrder, showAnswer, modifier, roundModifier, audioNonce, onReveal, onClose,
}: Props) {
  const firstBuzzer = teams.find((t) => t.id === buzzOrder[0]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="absolute inset-0 bg-[#04120b]/85 backdrop-blur-md" />
      <div className="ny-card z-10 flex max-h-[94vh] w-full max-w-4xl animate-slide-up flex-col">
        {onClose && <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/5 text-[#e8dcc8]/60 flex items-center justify-center hover:bg-white/10 hover:text-[#e8dcc8] transition-all"
          aria-label="Закрыть вопрос"
        ><X className="w-5 h-5" /></button>}
        {/* Прокручивается только содержимое, золотая рамка остаётся на месте. */}
        <div className="min-h-0 overflow-y-auto p-5 sm:p-9">

        {/* Category & Value */}
        <div className="text-center mb-5">
          <span className="inline-block px-4 py-1 rounded-full bg-[#c9a84c]/10 border border-[#c9a84c]/20 text-[#c9a84c]/80 text-sm uppercase tracking-wider mb-2">
            {question.category}
          </span>
          <div
            className="text-[#c9a84c] text-6xl sm:text-7xl font-black animate-pop-in"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >{question.value ?? '?'}</div>
          {question.valueHidden && (
            <div className="mt-2 text-xs font-bold uppercase tracking-wider text-[#e8dcc8]/55">
              Номинал скрыт · ожидаем ставку аукциона
            </div>
          )}
          <div className="divider text-lg">❄</div>
        </div>

        {/* Question */}
        <div className="relative mb-4 rounded-2xl border border-[#c9a84c]/30 bg-[#0d2818]/75 p-5 sm:p-8">
          <p className="text-balance text-center text-xl leading-relaxed text-[#fff6e3] sm:text-3xl">
            {question.question}
          </p>
          <MediaBlock image={question.image} audio={question.audio} autoPlay replayKey={audioNonce} />
        </div>

        {/* Buzzer priority */}
        {buzzOrder.length > 0 && !showAnswer && (
          <div className="mb-4 rounded-2xl bg-gradient-to-r from-red-500/15 to-orange-500/10 border border-red-400/30 px-4 py-3 text-center animate-slide-up">
            <div className="inline-flex items-center gap-2 text-red-300 font-black text-lg">
              <Zap className="w-5 h-5 fill-current" />
              {firstBuzzer?.emoji} {firstBuzzer?.name} — ПЕРВЫЙ НА КНОПКЕ!
            </div>
            {buzzOrder.length > 1 && (
              <div className="text-[#e8dcc8]/45 text-xs mt-1">
                Очередь: {buzzOrder.slice(1).map((id) => teams.find((t) => t.id === id)?.name).join(' → ')}
              </div>
            )}
          </div>
        )}

        {modifier && (
          <div className="relative mb-4 rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3 text-center">
            <div className="text-sm font-bold text-[#c9a84c]">{modifier.emoji} {modifier.name}</div>
            <div className="mt-1 text-xs leading-relaxed text-[#e8dcc8]/65">{modifier.description}</div>
          </div>
        )}
        {roundModifier && (
          <div className="relative mb-4 rounded-xl border border-blue-400/30 bg-blue-500/10 p-3 text-center">
            <div className="text-sm font-bold text-blue-300">{roundModifier.emoji} {roundModifier.name}</div>
            <div className="mt-1 text-xs leading-relaxed text-[#e8dcc8]/65">{roundModifier.description}</div>
          </div>
        )}

        {onReveal && (
          <div className="relative mb-5 text-center">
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
        {showAnswer && question.answer && (
          <div className="relative animate-slide-up rounded-2xl border-2 border-[#f1d67f]/60 bg-gradient-to-r from-[#c9a84c]/20 to-[#daa520]/10 p-5 text-center">
            <p className="text-xs uppercase tracking-widest text-[#e8dcc8]/55">Правильный ответ</p>
            <p className="mt-1 text-2xl font-bold text-[#f1d67f] sm:text-3xl">✨ {question.answer}</p>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
