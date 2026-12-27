import type { RoomModifier, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  modifier: RoomModifier | null;
  onResolveAskPoints: (decision: 'award' | 'none') => void;
}

/**
 * Read-only modifier status for the host. Presets are created with the room;
 * this panel never selects or replaces one. The sole host decision is the
 * explicitly requested ask_points award (or declining it).
 */
export default function ModifierPanel({ teams, modifier, onResolveAskPoints }: Props) {
  if (!modifier) return null;
  const teamName = (id: string | null) => teams.find((team) => team.id === id)?.name || id || '';
  const isAskPoints = modifier.id === 'ask_points';
  const pending = isAskPoints && modifier.resolution !== 'awarded' && modifier.resolution !== 'none';
  const requestTeam = modifier.teamId ? teamName(modifier.teamId) : null;
  const requestedAmount = modifier.requestedAmount ?? null;

  return (
    <div className="mb-4 rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[#c9a84c] text-sm font-black uppercase tracking-wider">
          🎭 Модификатор закреплён
        </div>
        <span className={`text-xs font-bold ${modifier.applied ? 'text-green-400' : 'text-[#c9a84c]/70'}`}>
          {modifier.applied ? '✓ применён' : 'ожидает кнопки'}
        </span>
      </div>

      <div className="rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3">
        <div className="text-[#e8dcc8] font-bold">
          {modifier.emoji} {modifier.name}
        </div>
        <div className="text-[#e8dcc8]/65 text-xs mt-1 leading-relaxed">{modifier.description}</div>
        {modifier.teamId && (
          <div className="text-[#c9a84c]/75 text-xs mt-1">
            Первый на кнопке: {requestTeam}
            {modifier.id === 'gift' && modifier.amount !== null ? ` · подарок: ${modifier.amount}` : ''}
          </div>
        )}
      </div>

      {isAskPoints && (
        <div className="mt-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3">
          {pending ? (
            <>
              <div className="text-sm text-[#e8dcc8]/75">
                {requestTeam
                  ? requestedAmount === null
                    ? `${requestTeam} ещё не указал сумму.`
                    : `${requestTeam} просит: ${requestedAmount > 0 ? '+' : ''}${requestedAmount} очков.`
                  : 'Ожидаем первой кнопки и запроса команды.'}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!requestTeam || requestedAmount === null}
                  onClick={() => onResolveAskPoints('award')}
                  className="rounded-lg border border-green-400/40 bg-green-500/15 px-3 py-2 text-sm font-bold text-green-300 disabled:opacity-30"
                >
                  {requestedAmount === null ? 'Начислить запрос' : `Начислить ${requestedAmount > 0 ? '+' : ''}${requestedAmount}`}
                </button>
                <button
                  type="button"
                  onClick={() => onResolveAskPoints('none')}
                  className="rounded-lg border border-[#c9a84c]/40 bg-[#c9a84c]/10 px-3 py-2 text-sm font-bold text-[#c9a84c]"
                >
                  Не начислять
                </button>
              </div>
              <p className="mt-2 text-xs text-[#e8dcc8]/45">
                Ведущий может начислить только запрошенную сумму либо не начислять ничего.
              </p>
            </>
          ) : (
            <div className="text-sm font-bold text-[#c9a84c]">
              {modifier.resolution === 'awarded'
                ? `✓ Ведущий начислил ${(modifier.amount ?? 0) > 0 ? '+' : ''}${modifier.amount ?? 0} очков`
                : '✓ Ведущий выбрал не начислять очки'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
