import type { BoardCategory, BoardQuestion, Team } from '../types';
import ScoreBoard from './ScoreBoard';
import { modifiersForRound } from '../shared/modifiers.mjs';

const modifierDotClasses: Record<string, string> = {
  immunity: 'bg-blue-400',
  gift: 'bg-pink-400',
  ask_points: 'bg-violet-400',
  auction: 'bg-orange-400',
  plus_minus: 'bg-emerald-400',
  gifts: 'bg-yellow-300',
};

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

  const cell = (q: BoardQuestion, className: string) => {
    const isAnswered = answeredQuestions.has(q.id);
    const hidden = q.value === null;
    return (
      <button
        key={q.id}
        onClick={() => onSelectQuestion?.(q.id)}
        disabled={isAnswered}
        aria-label={isAnswered
          ? `Вопрос за ${q.value ?? '?'} уже сыгран`
          : hidden ? 'Открыть вопрос со скрытым номиналом' : `Открыть вопрос за ${q.value}`}
        className={`cell relative rounded-lg text-center font-black md:rounded-xl ${className}`}
        title={q.modifier ? `${q.modifier.emoji} ${q.modifier.name}` : undefined}
      >
        {isAnswered ? '❄' : q.value ?? '?'}
        {q.modifier && (
          <span
            data-modifier={q.modifier.id}
            aria-hidden="true"
            className={`absolute right-1 top-1 h-2.5 w-2.5 rounded-full shadow-[0_0_6px_#c9a84c] ${modifierDotClasses[q.modifier.id] || 'bg-[#f1d67f]'}`}
          />
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col px-3 pb-6 md:px-6" style={{ minHeight: 'calc(100dvh - var(--bar, 0px))' }}>
      <div className="mb-4 mt-2 text-center">
        <h1 className="title-gold text-2xl md:text-4xl">{roundLabel}</h1>
        <p className="mt-1 text-sm text-[#e8dcc8]/65">Сыграно вопросов: {answeredCount} из {totalCount}</p>
        <div className="mx-auto mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-[#0d2818]/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#c9a84c] to-[#f4dc92] transition-all duration-500"
            style={{ width: `${totalCount ? (answeredCount / totalCount) * 100 : 0}%` }}
          />
        </div>
        <div className="board-mods mt-3 flex flex-wrap justify-center gap-1.5">
          {modifiersForRound(roundIndex).map((modifier) => (
            <span key={modifier.id} className="rounded-full border border-[#c9a84c]/25 bg-[#0d2818]/80 px-2.5 py-1 text-[11px] text-[#e8dcc8]/75">
              {modifier.emoji} {modifier.name}
            </span>
          ))}
        </div>
      </div>

      <div className="mx-auto mb-3 w-full max-w-7xl">
        <div className="mb-2 flex items-center justify-between px-1 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#c9a84c]/70">Места и очки</span>
          <span className="text-[#e8dcc8]/40">{teams.filter((team) => team.claimed).length} из 3 команд подключено</span>
        </div>
        <ScoreBoard teams={teams} compact />
      </div>

      <div className="flex flex-1 items-start justify-center">
        <div className="ny-card w-full max-w-7xl p-3 md:p-4">
          <p className="mb-3 text-center text-xs text-[#e8dcc8]/45">
            Темы и вопросы перемешаны для этой комнаты · выберите клетку
          </p>
          {/* SIQ has sixteen themes per round and one theme with six cards.
              Category cards keep every theme intact instead of forcing the old
              five-column/five-row table. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat) => {
              const columns = cat.questions.length > 5 ? 3 : Math.max(1, cat.questions.length);
              return (
                <section key={cat.id || cat.name} className="min-w-0 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-2.5">
                  <h2
                    className="mb-2 flex min-h-[42px] items-center justify-center rounded-lg border border-[#c9a84c]/35 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center text-sm font-bold leading-tight text-[#fff1d6]"
                    style={{ fontFamily: 'var(--font-heading)' }}
                  >
                    {cat.name}
                  </h2>
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
                  >
                    {cat.questions.map((question) => cell(question, 'board-cell min-h-[48px] p-2 text-lg'))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
