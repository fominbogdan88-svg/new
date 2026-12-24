import { RoundData } from '../types';
import { Team } from '../types';
import ScoreBoard from './ScoreBoard';
import { ChevronRight } from 'lucide-react';
import { modifiersForRound } from '../shared/modifiers.mjs';

interface Props {
  roundData: RoundData;
  answeredQuestions: Set<string>;
  teams: Team[];
  onSelectQuestion: (id: string) => void;
  onScoreChange: (teamId: number, delta: number) => void;
  onNextRound: () => void;
  roundLabel: string;
  roundIndex: number;
  nextLabel: string;
}

export default function GameBoard({
  roundData,
  answeredQuestions,
  teams,
  onSelectQuestion,
  onScoreChange,
  onNextRound,
  roundLabel,
  roundIndex,
  nextLabel,
}: Props) {
  const allAnswered = roundData.categories.every((cat) =>
    cat.questions.every((q) => answeredQuestions.has(q.id))
  );

  const answeredCount = roundData.categories.reduce(
    (acc, cat) => acc + cat.questions.filter((q) => answeredQuestions.has(q.id)).length,
    0
  );
  const totalCount = roundData.categories.reduce((acc, cat) => acc + cat.questions.length, 0);

  return (
    <div className="min-h-screen p-3 md:p-6 flex flex-col">
      {/* Header */}
      <div className="text-center mb-3">
        <h1
          className="text-3xl md:text-5xl font-black text-[#c9a84c] mb-1"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {roundLabel} · табло
        </h1>
        <p className="text-[#e8dcc8]/40 text-sm">
          Вопросов отвечено: {answeredCount} / {totalCount}
        </p>
        <p className="text-[#c9a84c]/55 text-xs mt-1">
          Модификаторы раунда: {modifiersForRound(roundIndex).map((modifier) => `${modifier.emoji} ${modifier.name}`).join(' · ')}
        </p>
      </div>

      {/* Score bar */}
      <div className="mb-3">
        <div className="mb-2 flex items-center justify-between px-1 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#c9a84c]/70">Места и очки</span>
          <span className="text-[#e8dcc8]/40">{teams.filter((team) => team.claimed).length} из 3 команд подключено</span>
        </div>
        <ScoreBoard teams={teams} onScoreChange={onScoreChange} compact />
      </div>

      {/* Game Board */}
      <div className="flex-1 flex items-start justify-center">
        <div className="bg-[#1a3a2a]/95 backdrop-blur-md rounded-2xl p-2.5 md:p-4 border-2 border-[#c9a84c]/40 shadow-2xl w-full max-w-6xl">
          <div
            className="grid gap-1.5 md:gap-2.5"
            style={{ gridTemplateColumns: `repeat(${roundData.categories.length}, 1fr)` }}
          >
            {/* Category Headers */}
            {roundData.categories.map((cat) => (
              <div
                key={cat.name}
                className="bg-[#0d2818]/90 border border-[#c9a84c]/30 rounded-lg md:rounded-xl p-2 md:p-3.5 text-center min-h-[50px] md:min-h-[70px] flex items-center justify-center"
              >
                <span
                  className="text-[#e8dcc8] font-bold text-[11px] md:text-sm lg:text-base leading-tight block"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {cat.name}
                </span>
              </div>
            ))}

            {/* Question Cells */}
            {[0, 1, 2, 3, 4].map((qIndex) =>
              roundData.categories.map((cat) => {
                const q = cat.questions[qIndex];
                const isAnswered = answeredQuestions.has(q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => !isAnswered && onSelectQuestion(q.id)}
                    disabled={isAnswered}
                    className={`
                      rounded-lg md:rounded-xl p-2 md:p-4 text-center font-bold text-lg md:text-2xl lg:text-3xl
                      transition-all duration-200 border min-h-[45px] md:min-h-[60px]
                      ${
                        isAnswered
                          ? 'bg-[#0d2818]/20 border-[#c9a84c]/5 text-[#c9a84c]/10 cursor-default'
                          : 'bg-gradient-to-b from-[#c9a84c]/15 to-[#c9a84c]/5 border-[#c9a84c]/35 text-[#c9a84c] hover:from-[#c9a84c]/30 hover:to-[#c9a84c]/15 hover:border-[#c9a84c]/60 hover:scale-[1.05] hover:shadow-lg hover:shadow-[#c9a84c]/15 cursor-pointer active:scale-95'
                      }
                    `}
                  >
                    {isAnswered ? '' : q.value}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Next Round Button */}
      <div className="text-center mt-4">
        <button
          onClick={onNextRound}
          className={`
            px-8 py-3 rounded-xl font-bold text-lg flex items-center gap-2 mx-auto transition-all
            ${
              allAnswered
                ? 'bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] shadow-lg shadow-[#c9a84c]/30 animate-glow hover:scale-105'
                : 'bg-[#c9a84c]/15 border border-[#c9a84c]/25 text-[#c9a84c]/80 hover:bg-[#c9a84c]/25 hover:text-[#c9a84c]'
            }
          `}
        >
          {nextLabel}
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
