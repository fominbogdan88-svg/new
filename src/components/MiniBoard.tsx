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
 * Мини-версия табло текущего раунда на телефоне команды.
 * Видно, какие темы и номиналы ещё не сыграны, какая ячейка открыта,
 * кто получил автоматический бонус и как изменились счета.
 * Ячейки не нажимаются: вопрос выбирает только ведущий.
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
  const bonusTeam = bonusTeamId ? teams.find((team) => team.id === bonusTeamId) : null;

  return (
    <div className="ny-card mb-3 rounded-2xl p-2" aria-label="Мини-табло текущего раунда">
      <div className="space-y-1.5">
        {categories.map((category) => (
          <div
            key={category.id || category.name}
            className="flex items-stretch gap-1.5 rounded-lg border border-[#c9a84c]/25 bg-[#0d2818]/60 p-1.5"
          >
            <div
              className="grid min-w-0 flex-1 gap-1"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {category.questions.map((q) => {
                const played = answeredSet.has(q.id);
                const opened = q.id === currentId;
                const bonusMine = opened && bonusTeamId === myTeamId;
                const bonusOther = opened && Boolean(bonusTeamId) && bonusTeamId !== myTeamId;
                const cls = played
                  ? 'border border-white/5 bg-white/[0.03] text-[#e8dcc8]/20 line-through'
                  : opened
                    ? bonusMine
                      ? 'border border-green-400/70 bg-green-500/20 text-green-200'
                      : bonusOther
                        ? 'border border-[#f1d67f]/70 bg-[#c9a84c]/20 text-[#f1d67f]'
                        : 'border border-[#c9a84c] bg-[#c9a84c]/20 text-[#f1d67f]'
                    : 'cell border';
                return (
                  <div
                    key={q.id}
                    className={`flex h-6 items-center justify-center rounded-md text-[10px] font-bold tabular-nums ${cls}`}
                    title={`${category.name} · ${q.value}${played ? ' — сыграно' : opened ? ' — открыт' : ''}`}
                  >
                    {q.value}
                  </div>
                );
              })}
            </div>
            <div className="flex w-16 shrink-0 items-center justify-center rounded-md border border-[#c9a84c]/30 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 px-1 text-center text-[9px] font-bold leading-tight text-[#fff1d6]">
              {category.name}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 px-1 pt-1.5 text-[9px] uppercase tracking-wider text-[#e8dcc8]/45">
        <span>Раунд · вопросы выбирает ведущий</span>
        {bonusTeam ? (
          <span className={bonusTeam.id === myTeamId ? 'font-bold text-green-300' : 'font-bold text-[#f1d67f]'}>
            +{bonusAmount} {bonusTeam.emoji} {bonusTeam.name}
          </span>
        ) : (
          <span>первая кнопка = бонус</span>
        )}
      </div>
    </div>
  );
}
