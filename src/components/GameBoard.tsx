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

  const cell = (q: RoundData['categories'][number]['questions'][number], className: string) => {
    const isAnswered = answeredQuestions.has(q.id);
    return (
      <button
        key={q.id}
        onClick={() => onSelectQuestion(q.id)}
        disabled={isAnswered}
        aria-label={isAnswered ? `Вопрос за ${q.value} уже сыгран` : `Открыть вопрос за ${q.value}`}
        className={`cell rounded-lg text-center font-black md:rounded-xl ${className}`}
      >
        {isAnswered ? '❄' : q.value}
      </button>
    );
  };

  return (
    <div className="flex flex-col px-3 pb-6 md:px-6" style={{ minHeight: 'calc(100dvh - var(--bar, 0px))' }}>
      <div className="mb-4 mt-2 text-center">
        <h1 className="title-gold text-2xl md:text-4xl">{roundLabel}</h1>
        <p className="mt-1 text-sm text-[#e8dcc8]/65">Сыграно вопросов: {answeredCount} из {totalCount}</p>
        <div className="mx-auto mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-[#0d2818]/80">
          <div className="h-full rounded-full bg-gradient-to-r from-[#c9a84c] to-[#f4dc92] transition-all duration-500" style={{ width: `${(answeredCount / totalCount) * 100}%` }} />
        </div>
        <div className="board-mods mt-3 flex flex-wrap justify-center gap-1.5">
          {modifiersForRound(roundIndex).map((modifier) => (
            <span key={modifier.id} className="rounded-full border border-[#c9a84c]/25 bg-[#0d2818]/80 px-2.5 py-1 text-[11px] text-[#e8dcc8]/75">
              {modifier.emoji} {modifier.name}
            </span>
          ))}
        </div>
      </div>

      <div className="mx-auto mb-3 w-full max-w-6xl">
        <div className="mb-2 flex items-center justify-between px-1 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#c9a84c]/70">Места и очки</span>
          <span className="text-[#e8dcc8]/40">{teams.filter((team) => team.claimed).length} из 3 команд подключено</span>
        </div>
        <ScoreBoard teams={teams} onScoreChange={onScoreChange} compact />
      </div>

      <div className="flex flex-1 items-start justify-center">
        <div className="ny-card w-full max-w-6xl p-3 md:p-4">
          {/* Широкие экраны: классическое табло */}
          <div
            className="relative hidden gap-2.5 md:grid"
            style={{ gridTemplateColumns: `repeat(${roundData.categories.length}, minmax(0, 1fr))` }}
          >
            {roundData.categories.map((cat) => (
              <div key={cat.name} className="board-head flex min-h-[78px] items-center justify-center rounded-xl border border-[#c9a84c]/45 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center">
                <span className="hyphens-auto break-words text-sm font-bold leading-tight text-[#fff1d6] lg:text-base" style={{ fontFamily: 'var(--font-heading)' }}>
                  {cat.name}
                </span>
              </div>
            ))}
            {[0, 1, 2, 3, 4].map((qIndex) =>
              roundData.categories.map((cat) => cell(cat.questions[qIndex], 'board-cell min-h-[68px] p-3 text-2xl lg:text-3xl'))
            )}
          </div>

          {/* Телефоны: тема и её вопросы в ряд */}
          <div className="relative space-y-3 md:hidden">
            {roundData.categories.map((cat) => (
              <div key={cat.name}>
                <div className="mb-1.5 text-center text-sm font-bold text-[#e8dcc8]" style={{ fontFamily: 'var(--font-heading)' }}>{cat.name}</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {cat.questions.map((q) => cell(q, 'min-h-[48px] text-base'))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <button
          onClick={onNextRound}
          className={`inline-flex items-center gap-2 rounded-full px-8 py-3 font-bold transition-all ${
            allAnswered
              ? 'btn-gold animate-glow'
              : 'border border-[#c9a84c]/40 bg-[#0d2818]/90 text-[#c9a84c] hover:border-[#c9a84c] hover:text-[#f1d67f]'
          }`}
        >
          {nextLabel.replace(' →', '')}
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
