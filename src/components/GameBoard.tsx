import type { BoardCategory, BoardQuestion, Team } from '../types';
import ScoreBoard from './ScoreBoard';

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
        title={q.sourceModifier ? 'Вопрос с модификатором из исходника' : undefined}
      >
        {isAnswered ? '❄' : q.value ?? '?'}
        {q.sourceModifier && (
          <span
            data-source-modifier="true"
            aria-hidden="true"
            className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-[#e8dcc8]/70 bg-transparent"
            title="Вопрос с модификатором из исходника"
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
            Для комнаты выбраны 5 тем из трёх архивов (50% / 25% / 25%) · нейтральная точка — вопрос с модификатором из исходника
          </p>
          {/* Questions stay on the left; the source theme is on the right.
              Each room still draws five themes, with every source card intact. */}
          <div className="space-y-3">
            {categories.map((cat) => {
              const columns = cat.questions.length > 5 ? 3 : Math.max(1, cat.questions.length);
              return (
                <section
                  key={cat.id || cat.name}
                  className="flex items-stretch gap-2 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-2.5 sm:gap-3"
                >
                  <div
                    className="grid min-w-0 flex-1 gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
                  >
                    {cat.questions.map((question) => cell(question, 'board-cell min-h-[48px] p-2 text-lg'))}
                  </div>
                  <h2
                    className="flex w-28 shrink-0 items-center justify-center rounded-lg border border-[#c9a84c]/35 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center text-sm font-bold leading-tight text-[#fff1d6] sm:w-48"
                    style={{ fontFamily: 'var(--font-heading)' }}
                  >
                    <span>{cat.name}{cat.archive ? ` · архив ${cat.archive}` : ''}</span>
                  </h2>
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
