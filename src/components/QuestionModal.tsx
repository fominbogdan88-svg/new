import { X, Eye, EyeOff, Check, Minus, Zap } from 'lucide-react';
import type { ModifierConfig, RoomModifier, RoomTeam } from '../types';
import ModifierPanel from './ModifierPanel';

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
  onVerdict: (teamId: string, verdict: 'correct' | 'wrong' | null) => void;
  onModifier: (id: string, config: ModifierConfig) => void;
  onClose: () => void;
}

export default function QuestionModal({
  question, teams, buzzOrder, showAnswer, modifier, roundIndex, onReveal, onVerdict, onModifier, onClose,
}: Props) {
  const firstBuzzer = teams.find((t) => t.id === buzzOrder[0]);
  const restrictedTeamId = modifier && (modifier.id === 'cat_in_bag' || modifier.id === 'auction')
    ? modifier.teamId
    : null;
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

        {/* Team scoring + phone answers */}
        <div className="border-t border-[#c9a84c]/15 pt-4">
          <p className="text-[#e8dcc8]/40 text-sm text-center mb-3 uppercase tracking-wider">
            Очки и ответы команд
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {teams.map((team, idx) => {
              const status = team.verdict;
              const isRestricted = Boolean(restrictedTeamId && team.id !== restrictedTeamId);
              const baseValue = modifier?.id === 'auction' && modifier.teamId === team.id && modifier.amount !== null
                ? modifier.amount
                : question.value;
              const correctValue = modifier?.id === 'double' ? baseValue * 2 : baseValue;
              const wrongValue = modifier?.id === 'risk_free' ||
                (modifier?.id === 'immunity' && modifier.teamId === team.id) ? 0 : baseValue;
              return (
                <div
                  key={team.id}
                  className={`rounded-xl p-3 border transition-all ${
                    status === 'correct'
                      ? 'bg-green-900/25 border-green-500/40'
                      : status === 'wrong'
                        ? 'bg-red-900/25 border-red-500/40'
                        : 'bg-[#0d2818]/60 border-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full flex-shrink-0" style={{ backgroundColor: team.color }} />
                    <span className="text-[#e8dcc8] font-medium flex-1 truncate text-sm">
                      <span className="opacity-40 mr-1">{idx + 1}.</span>
                      {team.emoji} {team.name}
                      {!team.claimed && <span className="text-[10px] opacity-40 ml-1">(офлайн)</span>}
                      {status === 'correct' && <span className="ml-1 text-green-400">✓</span>}
                      {status === 'wrong' && <span className="ml-1 text-red-400">✗</span>}
                    </span>
                    <button
                      disabled={isRestricted}
                      onClick={() => onVerdict(team.id, status === 'wrong' ? null : 'wrong')}
                      title={isRestricted ? 'По модификатору отвечает другая команда' : `Списать ${wrongValue}`}
                      className={`flex items-center gap-1 px-2.5 py-2 rounded-lg border text-sm font-semibold transition disabled:opacity-20 ${
                        status === 'wrong'
                          ? 'bg-red-600/40 border-red-500 text-white'
                          : 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                      }`}
                    ><Minus className="w-3 h-3" />{wrongValue}</button>
                    <button
                      disabled={isRestricted}
                      onClick={() => onVerdict(team.id, status === 'correct' ? null : 'correct')}
                      title={isRestricted ? 'По модификатору отвечает другая команда' : `Начислить ${correctValue}`}
                      className={`flex items-center gap-1 px-2.5 py-2 rounded-lg border text-sm font-semibold transition disabled:opacity-20 ${
                        status === 'correct'
                          ? 'bg-green-600/40 border-green-500 text-white'
                          : 'bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20'
                      }`}
                    ><Check className="w-3 h-3" />+{correctValue}</button>
                  </div>
                  {team.answer && (
                    <div className="mt-2 text-xs text-[#e8dcc8]/65 bg-[#0d2818]/80 rounded-lg px-2.5 py-1.5 border border-white/5">
                      <span className="text-[#c9a84c]/60 mr-1">ответ:</span>{team.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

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
