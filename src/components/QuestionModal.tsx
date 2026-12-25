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
      <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />
      <div className="relative bg-gradient-to-b from-[#1a3a2a] to-[#0d2818] border-2 border-[#c9a84c]/50 rounded-3xl p-5 sm:p-9 max-w-4xl w-full shadow-2xl shadow-[#c9a84c]/10 z-10 animate-slide-up max-h-[94vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/5 text-[#e8dcc8]/60 flex items-center justify-center hover:bg-white/10 hover:text-[#e8dcc8] transition-all"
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
        </div>

        {/* Question */}
        <div className="bg-[#0d2818]/60 rounded-2xl p-5 sm:p-7 mb-4 border border-[#c9a84c]/15">
          <p className="text-[#e8dcc8] text-xl sm:text-2xl text-center leading-relaxed">
            {question.question}
          </p>
        </div>

        <ModifierPanel
          teams={teams}
          roundIndex={roundIndex}
          modifier={modifier}
          questionValue={question.value}
          disabled={modifierDisabled}
          onApply={onModifier}
        />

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

        {/* Answer Toggle */}
        <div className="text-center mb-5">
          <button
            onClick={onReveal}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#c9a84c]/15 border border-[#c9a84c]/30 text-[#c9a84c] font-semibold hover:bg-[#c9a84c]/25 transition-all hover:scale-105 active:scale-95"
          >
            {showAnswer ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            {showAnswer ? 'Скрыть ответ' : 'Показать ответ (Пробел)'}
          </button>
          {showAnswer && (
            <div className="mt-4 bg-gradient-to-r from-[#c9a84c]/10 to-[#daa520]/10 border border-[#c9a84c]/30 rounded-xl p-5 animate-slide-up">
              <p className="text-[#c9a84c] text-xl sm:text-2xl font-bold">✨ {question.answer}</p>
            </div>
          )}
        </div>

        <AnswerReview
          teams={teams}
          modifier={modifier}
          questionValue={question.value}
          onVerdict={onVerdict}
        />

        <div className="mt-5 text-center">
          <button
            onClick={onClose}
            className="px-10 py-3.5 rounded-xl bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-bold text-lg hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-lg shadow-[#c9a84c]/20 hover:scale-105 active:scale-95"
          >
            Закрыть вопрос → табло
          </button>
        </div>
      </div>
    </div>
  );
}
