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
 * Темы слева, ровные столбцы цен справа; видно, какие клетки сыграны,
 * какая открыта и кто получил автоматический бонус.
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
      <div
        className="grid items-center gap-1.5 px-0.5 pb-1.5"
        style={{ gridTemplateColumns: `minmax(0, 1.15fr) repeat(${columns}, minmax(0, 1fr))` }}
      >
        <div className="flex h-6 items-center justify-center rounded-md border border-[#c9a84c]/40 bg-gradient-to-br from-[#3d1216] to-[#1a0a0c] text-[9px] font-bold text-[#f1d67f]" style={{ fontFamily: 'var(--font-heading)' }}>
          Раунд
        </div>
        {Array.from({ length: columns }, (_, index) => (
          <div
            key={`mini-head-${index}`}
            className="flex h-6 items-center justify-center rounded-md border border-[#c9a84c]/40 bg-[#0d2818]/80 text-[9px] font-black tabular-nums text-[#f1d67f]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {categories.find((c) => c.questions[index])?.questions[index]?.value ?? ''}
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        {categories.map((category) => (
          <div
            key={category.id || category.name}
            className="grid items-stretch gap-1.5 rounded-lg border border-[#c9a84c]/25 bg-[#0d2818]/60 p-1.5"
            style={{ gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 2.6fr)' }}
          >
            <div className="flex min-w-0 items-center justify-center rounded-md border border-[#c9a84c]/35 bg-gradient-to-b from-[#6e1f24]/90 to-[#3d1216]/90 px-1 py-1 text-center text-[9px] font-bold leading-tight text-[#fff1d6]">
              <span className="break-words" title={category.name}>{category.name}</span>
            </div>
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {category.questions.map((q) => {
                const played = answeredSet.has(q.id);
                const opened = q.id === currentId;
                const bonusMine = opened && bonusTeamId === myTeamId;
                const bonusOther = opened && Boolean(bonusTeamId) && bonusTeamId !== myTeamId;
                const cls = played
                  ? 'border border-white/5 bg-white/[0.03] text-[#e8dcc8]/20'
                  : opened
                    ? bonusMine
                      ? 'border border-green-400/70 bg-green-500/20 text-green-200'
                      : bonusOther
                        ? 'border border-[#f1d67f]/70 bg-[#c9a84c]/25 text-[#f1d67f]'
                        : 'border border-[#f1d67f] bg-[#c9a84c]/25 text-[#f1d67f]'
                    : 'cell border';
                return (
                  <div
                    key={q.id}
                    className={`flex h-6 items-center justify-center rounded-md text-[10px] font-bold tabular-nums ${cls}`}
                    title={`${category.name} · ${q.value}${played ? ' — сыграно' : opened ? ' — открыт' : ''}`}
                  >
                    {played ? '—' : q.value}
                  </div>
                );
              })}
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
