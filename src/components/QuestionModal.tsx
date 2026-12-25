import { X, Eye, EyeOff, Zap } from 'lucide-react';
import type { ModifierConfig, RoomModifier, RoomTeam } from '../types';
import ModifierPanel from './ModifierPanel';
import AnswerReview from './AnswerReview';

interface Props {
  question: {
    id: string;
    category: string;
    value: number;
    question: string;
    answer: string;
  };
  teams: RoomTeam[];
  buzzOrder: string[];
  showAnswer: boolean;
  modifier: RoomModifier | null;
  roundIndex: number;
  onReveal: () => void;
  onVerdict: (teamId: string, verdict: 'correct' | 'wrong' | 'zero' | null) => void;
  onModifier: (id: string, config: ModifierConfig) => void;
  onClose: () => void;
}

export default function QuestionModal({
  question, teams, buzzOrder, showAnswer, modifier, roundIndex, onReveal, onVerdict, onModifier, onClose,
}: Props) {
  const firstBuzzer = teams.find((t) => t.id === buzzOrder[0]);
  const modifierDisabled = buzzOrder.length > 0 || teams.some((team) => team.verdict) || Boolean(modifier?.applied);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="absolute inset-0 bg-[#04120b]/85 backdrop-blur-md" />
      <div className="ny-card z-10 max-h-[94vh] w-full max-w-4xl animate-slide-up overflow-y-auto p-5 sm:p-9">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/5 text-[#e8dcc8]/60 flex items-center justify-center hover:bg-white/10 hover:text-[#e8dcc8] transition-all"
          aria-label="Закрыть вопрос"
        ><X className="w-5 h-5" /></button>

        {/* Category & Value */}
        <div className="text-center mb-5">
          <span className="inline-block px-4 py-1 rounded-full bg-[#c9a84c]/10 border border-[#c9a84c]/20 text-[#c9a84c]/80 text-sm uppercase tracking-wider mb-2">
            {question.category}
          </span>
          <div
            className="text-[#c9a84c] text-6xl sm:text-7xl font-black animate-pop-in"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >{question.value}</div>
          <div className="divider text-lg">❄</div>
        </div>

        {/* Question */}
        <div className="relative mb-4 rounded-2xl border border-[#c9a84c]/30 bg-[#0d2818]/75 p-5 sm:p-8">
          <p className="text-balance text-center text-xl leading-relaxed text-[#fff6e3] sm:text-3xl">
            {question.question}
          </p>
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

        {/* Answer */}
        <div className="relative mb-5 text-center">
          <button onClick={onReveal} className="btn-gold inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold">
            {showAnswer ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            {showAnswer ? 'Скрыть ответ' : 'Показать ответ'}
            <kbd className="hidden rounded bg-[#173324]/15 px-1.5 text-xs sm:inline">Пробел</kbd>
          </button>
          {showAnswer && (
            <div className="animate-slide-up mt-4 rounded-2xl border-2 border-[#f1d67f]/60 bg-gradient-to-r from-[#c9a84c]/20 to-[#daa520]/10 p-5">
              <p className="text-xs uppercase tracking-widest text-[#e8dcc8]/55">Правильный ответ</p>
              <p className="mt-1 text-2xl font-bold text-[#f1d67f] sm:text-3xl">✨ {question.answer}</p>
            </div>
          )}
        </div>

        {/* Модификаторы свёрнуты, чтобы не отвлекать от вопроса */}
        <details className="group relative mb-4" open={modifier ? true : undefined}>
          <summary className="mb-2 list-none text-center text-sm font-bold text-[#c9a84c]/85 hover:text-[#f1d67f]">
            🎭 Модификаторы <span className="inline-block transition group-open:rotate-180">▾</span>
          </summary>
        <ModifierPanel
          teams={teams}
          roundIndex={roundIndex}
          modifier={modifier}
          questionValue={question.value}
          disabled={modifierDisabled}
          onApply={onModifier}
        />
        </details>

        <AnswerReview
          teams={teams}
          modifier={modifier}
          questionValue={question.value}
          onVerdict={onVerdict}
        />

        <div className="relative mt-5 text-center">
          <button
            onClick={onClose}
            className="btn-gold rounded-xl px-10 py-3.5 text-lg font-bold"
          >
            Закрыть вопрос → табло
          </button>
        </div>
      </div>
    </div>
  );
}
