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

/**
 * Табло в классическом формате «Своей игры»: слева столбец тем,
 * справа ровные столбцы клеток с номиналами (по одному на строку темы).
 * Оформление — новогоднее: зелёно-золотое, темы на бордовых плашках.
 */
export default function GameBoard({
  categories,
  answeredQuestions,
  teams,
  onSelectQuestion,
  roundLabel,
  roundIndex,
}: Props) {
  const columns = Math.max(1, ...categories.map((cat) => cat.questions.length));
  // Номиналы ведём по первому столбцу: в каждом раунде это ровная лестница
  // (100–500 / 200–1000 / 300–1500), остальные темы стоят по тем же строкам.
  const values = Array.from(
    { length: columns },
    (_, index) => categories.find((cat) => cat.questions[index])?.questions[index]?.value ?? null,
  );
  const gridStyle = { gridTemplateColumns: `minmax(0, 1.15fr) repeat(${columns}, minmax(0, 1fr))` };

  const cell = (category: BoardCategory, rowIndex: number): BoardQuestion | null =>
    category.questions[rowIndex] ?? null;

  const renderCell = (q: BoardQuestion | null, key: string) => {
    if (!q || answeredQuestions.has(q.id)) {
      return (
        <div
          key={key}
          aria-hidden="true"
          className="flex h-12 items-center justify-center rounded-lg border border-[var(--gold)]/10 bg-[var(--cell-done)]/50 md:h-16 md:rounded-xl"
        >
          <span className="text-base text-[var(--gold)]/25 md:text-2xl">—</span>
        </div>
      );
    }
    return (
      <button
        key={`${key}-${q.id}`}
        type="button"
        onClick={() => onSelectQuestion?.(q.id)}
        disabled={!onSelectQuestion}
        aria-label={`Открыть вопрос за ${q.value}`}
        className="cell relative flex h-12 items-center justify-center rounded-lg text-center text-base font-black tabular-nums md:h-16 md:rounded-xl md:text-2xl lg:text-3xl"
      >
        {q.value}
        {q.sourceModifier && (
          <span
            data-source-modifier="true"
            aria-hidden="true"
            title="Вопрос с модификатором из исходника"
            className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border border-[var(--gold-soft)]/80 bg-transparent"
          />
        )}
      </button>
    );
  };

  return (
    <div className="flex min-h-[calc(100dvh-var(--bar,0px))] flex-col px-3 pb-6 md:px-6" style={{ '--bar': '5.5rem' } as React.CSSProperties}>
      <div className="mb-3 mt-2 text-center">
        <h1 className="title-gold text-2xl md:text-4xl">{roundLabel}</h1>
      </div>

      <div className="mx-auto mb-3 w-full max-w-7xl">
        <ScoreBoard teams={teams} compact />
      </div>

      <div className="flex flex-1 items-start justify-center">
        <div className="ny-card w-full max-w-7xl p-2 md:p-5">
          {/* Шапка табло: угловая плашка и столбцы с номиналами */}
          <div className="grid gap-1.5 md:gap-2" style={gridStyle}>
            <div
              className="flex h-12 items-center justify-center rounded-lg border border-[var(--gold)]/40 bg-[var(--surface)]/85 text-center md:h-16 md:rounded-xl"
              style={{ fontFamily: 'var(--font-heading)' }}
            >
              <span className="title-gold text-sm font-black uppercase tracking-wider md:text-xl">Раунд {roundIndex + 1}</span>
            </div>
            {values.map((value, index) => (
              <div
                key={`head-${index}`}
                className="flex h-12 items-center justify-center rounded-lg border border-[var(--gold)]/40 bg-[var(--surface)]/80 text-base font-black tabular-nums text-[var(--gold-soft)] md:h-16 md:rounded-xl md:text-2xl"
                style={{ fontFamily: 'var(--font-heading)' }}
              >
                {value ?? ''}
              </div>
            ))}
          </div>

          {/* Строки: тема слева в бордовой плашке, клетки с ценами справа */}
          <div className="mt-1.5 space-y-1.5 md:mt-2 md:space-y-2">
            {categories.map((cat) => (
              <section key={cat.id || cat.name} className="grid gap-1.5 md:gap-2" style={gridStyle}>
                <h2
                  className="flex h-12 min-w-0 flex-col items-center justify-center rounded-lg border border-[var(--gold)]/40 bg-gradient-to-b from-[var(--plate-from)]/95 to-[var(--plate-to)]/95 p-1 text-center text-xs font-black leading-tight text-[var(--plate-text)] md:h-16 md:rounded-xl md:p-2 md:text-lg xl:text-xl"
                  style={{ fontFamily: 'var(--font-heading)' }}
                  title={cat.name}
                >
                  <span className="line-clamp-3 break-words">{cat.name}</span>
                  {cat.archive && (
                    <span className="mt-0.5 hidden text-[10px] font-normal uppercase tracking-wider text-[var(--gold-soft)]/60 md:block">
                      архив {cat.archive}
                    </span>
                  )}
                </h2>
                {Array.from({ length: columns }, (_, rowIndex) =>
                  renderCell(cell(cat, rowIndex), `${cat.id || cat.name}-${rowIndex}`),
                )}
              </section>
            ))}
          </div>
        </div>
      </div>

      {!categories.length && (
        <p className="mt-6 text-center text-sm text-[var(--cream)]/60">Темы ещё не разыграны — выберите раунд.</p>
      )}
    </div>
  );
}
