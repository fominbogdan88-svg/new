import type { BoardCategory, RoomTeam } from '../types';

interface Props {
  categories: BoardCategory[];
  answered: string[];
  currentId: string | null;
  /** Кто первым нажал кнопку на открытом вопросе и уже получил бонус. */
  bonusTeamId: string | null;
  bonusAmount: number;
  teams: RoomTeam[];
  myTeamId: string | null;
}

/**
 * Мини-версия классического табло на телефоне команды.
 * Одна общая сетка: сверху шапка с лестницей номиналов, слева тема, справа
 * клетки с ценами — поэтому столбцы стоят строго друг под другом.
 * Никаких служебных подписей: только темы, цены и, если бонус уже разыгран,
 * строка «+1000 Команда». Ячейки не нажимаются: вопрос выбирает ведущий.
 */
export default function MiniBoard({
  categories,
  answered,
  currentId,
  bonusTeamId,
  bonusAmount,
  teams,
  myTeamId,
}: Props) {
  if (!categories.length) return null;
  const answeredSet = new Set(answered);
  const columns = Math.max(1, ...categories.map((cat) => cat.questions.length));
  const gridStyle = { gridTemplateColumns: `minmax(0, 1.15fr) repeat(${columns}, minmax(0, 1fr))` };
  const bonusTeam = bonusTeamId ? teams.find((team) => team.id === bonusTeamId) : null;

  const cellClass = (played: boolean, opened: boolean, bonusMine: boolean, bonusOther: boolean) => {
    if (played) return 'border border-white/5 bg-white/[0.03] text-[var(--cream)]/20';
    if (!opened) return 'cell border';
    if (bonusMine) return 'border border-green-400/70 bg-green-500/20 text-green-200';
    if (bonusOther) return 'border border-[var(--gold-soft)]/70 bg-[var(--gold)]/25 text-[var(--gold-soft)]';
    return 'border border-[var(--gold-soft)] bg-[var(--gold)]/25 text-[var(--gold-soft)]';
  };

  return (
    <div className="ny-card mb-3 rounded-2xl p-1.5" aria-label="Табло текущего раунда">
      <div className="grid gap-1" style={gridStyle}>
        {/* шапка: лестница номиналов по столбцам */}
        <div className="flex h-6 items-center justify-center rounded-md border border-[var(--gold)]/40 bg-gradient-to-br from-[var(--plate-to)] to-[var(--plate-deep)] text-[9px] font-black text-[var(--gold-soft)]"
          style={{ fontFamily: 'var(--font-heading)' }}>
          🎄
        </div>
        {Array.from({ length: columns }, (_, index) => (
          <div
            key={`head-${index}`}
            className="flex h-6 items-center justify-center rounded-md border border-[var(--gold)]/45 bg-[var(--surface)]/85 text-[10px] font-black tabular-nums text-[var(--gold-soft)]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {categories.find((c) => c.questions[index])?.questions[index]?.value ?? ''}
          </div>
        ))}

        {/* строки: тема + клетки строго в тех же колонках */}
        {categories.map((category) => (
          <div key={category.id || category.name} className="contents">
            <div className="flex h-6 min-w-0 items-center justify-center rounded-md border border-[var(--gold)]/35 bg-gradient-to-b from-[var(--plate-from)]/90 to-[var(--plate-to)]/90 px-1 text-center text-[9px] font-bold leading-none text-[var(--plate-text)]"
              style={{ fontFamily: 'var(--font-heading)' }}>
              <span className="truncate" title={category.name}>{category.name}</span>
            </div>
            {Array.from({ length: columns }, (_, rowIndex) => {
              const q = category.questions[rowIndex];
              if (!q) {
                return <div key={`${category.id || category.name}-${rowIndex}`} className="h-6 rounded-md border border-white/5 bg-white/[0.02]" />;
              }
              const played = answeredSet.has(q.id);
              const opened = q.id === currentId;
              const bonusMine = opened && bonusTeamId === myTeamId;
              const bonusOther = opened && Boolean(bonusTeamId) && bonusTeamId !== myTeamId;
              return (
                <div
                  key={q.id}
                  className={`flex h-6 items-center justify-center rounded-md text-[10px] font-black tabular-nums ${cellClass(played, opened, bonusMine, bonusOther)}`}
                  title={`${category.name} · ${q.value}${played ? ' — сыграно' : opened ? ' — открыт' : ''}`}
                >
                  {played ? '—' : q.value}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* строка бонуса появляется только когда бонус уже кто-то забрал */}
      {bonusTeam && (
        <div className={`mt-1.5 rounded-md border px-2 py-1 text-center text-[10px] font-black ${
          bonusTeam.id === myTeamId
            ? 'border-green-400/60 bg-green-500/15 text-green-200'
            : 'border-[var(--gold)]/40 bg-[var(--gold)]/10 text-[var(--gold-soft)]'
        }`}>
          +{bonusAmount} · {bonusTeam.emoji} {bonusTeam.name}
        </div>
      )}
    </div>
  );
}
