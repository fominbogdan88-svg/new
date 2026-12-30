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
  const columns = Math.max(1, ...categories.map((cat) => cat.questions.length));
  const columnsStyle = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  const rowStyle = { gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 3fr)' };

  const cell = (q: BoardQuestion) => {
    if (answeredQuestions.has(q.id)) return <div key={q.id} aria-hidden="true" />;
    return (
      <button
        key={q.id}
        type="button"
        onClick={() => onSelectQuestion?.(q.id)}
        aria-label={`Открыть вопрос за ${q.value}`}
        className="cell relative flex h-12 items-center justify-center rounded-lg text-center text-lg font-black md:h-16 md:rounded-xl md:text-2xl lg:text-3xl tabular-nums"
      >
        {q.value}
        {q.sourceModifier && (
          <span
            data-source-modifier="true"
            aria-hidden="true"
            title="Вопрос с модификатором из исходника"
            className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border border-[#f1d67f]/80 bg-transparent"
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
        <div className="ny-card w-full max-w-7xl p-3 md:p-5">
          <p className="mb-3 text-center text-xs text-[#e8dcc8]/45">
            Для комнаты выбраны 5 тем из трёх архивов (50% / 25% / 25%) · нейтральная точка — вопрос с модификатором из исходника
          </p>
          <div className="space-y-2.5 md:space-y-3">
            {categories.map((cat) => (
              <section
                key={cat.id || cat.name}
                className="grid items-stretch gap-2 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-2 sm:gap-3"
                style={rowStyle}
              >
                <h2
                  className="flex min-w-0 flex-col items-center justify-center rounded-lg border border-[#c9a84c]/35 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 p-2 text-center text-sm font-bold leading-tight text-[#fff1d6] sm:text-base md:text-xl"
                  style={{ fontFamily: 'var(--font-heading)' }}
                  title={cat.name}
                >
                  <span className="break-words">{cat.name}</span>
                  {cat.archive && (
                    <span className="mt-0.5 text-[10px] font-normal uppercase tracking-wider text-[#f1d67f]/60">
                      архив {cat.archive}
                    </span>
                  )}
                </h2>
                <div className="grid gap-1.5 sm:gap-2" style={columnsStyle}>
                  {cat.questions.map(cell)}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
