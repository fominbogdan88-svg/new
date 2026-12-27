import type { BoardCategory, BoardQuestion, Team } from '../types';
import ScoreBoard from './ScoreBoard';
import { modifiersForRound } from '../shared/modifiers.mjs';

interface Props {
  categories: BoardCategory[];
  answeredQuestions: Set<string>;
  teams: Team[];
  /** Задаётся только на устройстве ведущего: без него клетки не открываются. */
  onSelectQuestion?: (id: string) => void;
  roundLabel: string;
  roundIndex: number;
}

export default function GameBoard({
  categories,
  answeredQuestions,
  teams,
  onSelectQuestion,
  roundLabel,
  roundIndex,
}: Props) {
  const answeredCount = categories.reduce(
    (acc, cat) => acc + cat.questions.filter((q) => answeredQuestions.has(q.id)).length,
    0,
  );
  const totalCount = categories.reduce((acc, cat) => acc + cat.questions.length, 0);

  const cell = (q: BoardQuestion | undefined, className: string, fallbackKey: string) => {
    if (!q) return <div key={fallbackKey} />;
    const isAnswered = answeredQuestions.has(q.id);
    const hidden = q.value === null;
    return (
      <div key={q.id} className="flex min-w-0 flex-col gap-1">
        <button
          onClick={() => onSelectQuestion?.(q.id)}
          disabled={isAnswered}
          aria-label={isAnswered
            ? `Вопрос за ${q.value ?? '?'} уже сыгран`
            : hidden ? 'Открыть вопрос со скрытым номиналом' : `Открыть вопрос за ${q.value}`}
          className={`cell rounded-lg text-center font-black md:rounded-xl ${className}`}
        >
          {isAnswered ? '❄' : q.value ?? '?'}
        </button>
      </div>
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
        <ScoreBoard teams={teams} compact />
      </div>

      <div className="flex flex-1 items-start justify-center">
        <div className="ny-card w-full max-w-6xl p-3 md:p-4">
          {/* Широкие экраны: классическое табло */}
          <div
            className="relative hidden gap-2.5 md:grid"
            style={{ gridTemplateColumns: `repeat(${categories.length}, minmax(0, 1fr))` }}
          >
            {categories.map((cat) => (
              <div key={cat.name} className="board-head flex min-h-[78px] items-center justify-center rounded-xl border border-[#c9a84c]/45 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center">
                <span className="hyphens-auto break-words text-sm font-bold leading-tight text-[#fff1d6] lg:text-base" style={{ fontFamily: 'var(--font-heading)' }}>
                  {cat.name}
                </span>
              </div>
            ))}
            {[0, 1, 2, 3, 4].map((qIndex) =>
              categories.map((cat) => cell(cat.questions[qIndex], 'board-cell min-h-[68px] p-3 text-2xl lg:text-3xl', `${cat.name}-${qIndex}`)),
            )}
          </div>

          {/* Телефоны: тема и её вопросы в ряд */}
          <div className="relative space-y-3 md:hidden">
            {categories.map((cat) => (
              <div key={cat.name}>
                <div className="mb-1.5 text-center text-sm font-bold text-[#e8dcc8]" style={{ fontFamily: 'var(--font-heading)' }}>{cat.name}</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {cat.questions.map((q) => cell(q, 'min-h-[48px] text-base', q.id))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
