import { Check, Minus, X } from 'lucide-react';
import type { RoomModifier, RoomTeam } from '../types';

type Verdict = 'correct' | 'wrong' | 'zero' | null;

interface Props {
  teams: RoomTeam[];
  modifier: RoomModifier | null;
  questionValue: number | null;
  roundModifier?: RoomModifier | null;
  immunityTeamId?: string | null;
  onVerdict: (teamId: string, verdict: Verdict) => void;
}

export default function AnswerReview({
  teams, modifier, questionValue, roundModifier, immunityTeamId, onVerdict,
}: Props) {
  const restrictedTeamId = modifier?.id === 'auction' ? modifier.teamId : null;
  const auctionPending = modifier?.id === 'auction' &&
    (!modifier.teamId || !modifier.betPlaced || modifier.amount === null);
  const gift = modifier?.id === 'gift';
  const askPointsPending = modifier?.id === 'ask_points' && modifier.resolution === 'pending';
  const verdictLocked = Boolean(gift || askPointsPending);

  return (
    <div className="border-t border-[#c9a84c]/15 pt-4">
      <div className="text-center mb-1">
        <p className="text-[#e8dcc8]/60 text-sm font-bold uppercase tracking-wider">
          Проверка ответов команд
        </p>
        <p className="text-[#e8dcc8]/40 text-xs mt-1">
          Виден текст ответа. Выберите вердикт: прибавить, снять или оставить 0.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        {teams.map((team) => {
          const status = team.verdict;
          const isRestricted = Boolean(
            (restrictedTeamId && team.id !== restrictedTeamId) || auctionPending || verdictLocked,
          );
          const lockTitle = gift
            ? modifier?.applied
              ? 'Подарок уже начислен; обычный вердикт не меняет счёт'
              : 'Подарок будет начислен первой команде; обычный вердикт не меняет счёт'
            : askPointsPending
              ? 'Сначала ведущий решит, начислять ли запрошенные очки'
              : isRestricted
                ? 'По модификатору отвечает другая команда'
                : '';
          const hasImmunity = immunityTeamId === team.id || roundModifier?.teamId === team.id ||
            (modifier?.id === 'immunity' && modifier.teamId === team.id);
          const baseValue = gift
            ? 0
            : modifier?.id === 'auction' && modifier.teamId === team.id && modifier.amount !== null
              ? modifier.amount
              : questionValue ?? 0;
          const correctValue = baseValue;
          const wrongValue = hasImmunity ? 0 : baseValue;
          const wrongLabel = wrongValue === 0 ? '0' : `−${wrongValue}`;
          const statusLabel = status === 'correct'
            ? '✓ Верно'
            : status === 'wrong'
              ? '✗ Неверно'
              : status === 'zero'
                ? '0 · Ноль'
                : 'Ожидает проверки';

          return (
            <div
              key={team.id}
              className={`rounded-xl p-3 border transition-all ${
                status === 'correct'
                  ? 'bg-green-900/25 border-green-500/40'
                  : status === 'wrong'
                    ? 'bg-red-900/25 border-red-500/40'
                    : status === 'zero'
                      ? 'bg-gray-700/25 border-gray-400/30'
                      : 'bg-[#0d2818]/60 border-white/5'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-[#c9a84c]/50 text-xs w-4">{team.slot + 1}.</span>
                <span className="text-[#e8dcc8] font-medium flex-1 truncate text-sm">
                  {team.emoji} {team.name}
                </span>
                <span className="text-[#c9a84c] text-xs font-bold whitespace-nowrap">
                  {team.score} очк.
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-2">
                {hasImmunity && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[11px] font-bold">
                    🛡️ Иммунитет · неверно = 0
                  </span>
                )}
                <span className={`inline-flex px-2 py-1 rounded-lg text-[11px] font-bold ${
                  status === 'correct'
                    ? 'bg-green-500/15 text-green-300'
                    : status === 'wrong'
                      ? 'bg-red-500/15 text-red-300'
                      : status === 'zero'
                        ? 'bg-gray-500/15 text-gray-300'
                        : 'bg-white/5 text-[#e8dcc8]/40'
                }`}>
                  {statusLabel}
                </span>
              </div>

              <div className="mt-2 rounded-lg bg-[#0d2818]/80 border border-white/5 px-2.5 py-2 text-xs sm:text-sm break-words">
                <span className="text-[#c9a84c]/60 mr-1">Ответ:</span>
                {team.answer
                  ? <span className="text-[#e8dcc8]/85">«{team.answer}»</span>
                  : <span className="text-[#e8dcc8]/30">команда не отправила текст</span>}
              </div>

              <div className="grid grid-cols-3 gap-1.5 mt-2">
                <button
                  disabled={isRestricted}
                  onClick={() => onVerdict(team.id, status === 'correct' ? null : 'correct')}
                  title={lockTitle || `Верно: прибавить ${correctValue}`}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition disabled:opacity-20 ${
                    status === 'correct'
                      ? 'bg-green-600/50 border-green-400 text-white'
                      : 'bg-green-500/10 border-green-500/25 text-green-300 hover:bg-green-500/20'
                  }`}
                ><Check className="w-3.5 h-3.5" />+{correctValue}</button>
                <button
                  disabled={isRestricted}
                  onClick={() => onVerdict(team.id, status === 'wrong' ? null : 'wrong')}
                  title={lockTitle || (hasImmunity ? 'Неверно, но иммунитет: 0 очков' : `Неверно: снять ${wrongValue}`)}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition disabled:opacity-20 ${
                    status === 'wrong'
                      ? 'bg-red-600/50 border-red-400 text-white'
                      : 'bg-red-500/10 border-red-500/25 text-red-300 hover:bg-red-500/20'
                  }`}
                >{wrongValue === 0 ? <X className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}{wrongLabel}</button>
                <button
                  disabled={isRestricted}
                  onClick={() => onVerdict(team.id, status === 'zero' ? null : 'zero')}
                  title={lockTitle || 'Оставить 0 очков за этот ответ'}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition disabled:opacity-20 ${
                    status === 'zero'
                      ? 'bg-gray-500/50 border-gray-300 text-white'
                      : 'bg-white/5 border-white/10 text-[#e8dcc8]/70 hover:bg-white/10'
                  }`}
                ><X className="w-3.5 h-3.5" />0</button>
              </div>

              {status && (
                <button
                  onClick={() => onVerdict(team.id, null)}
                  className="mt-2 text-[11px] text-[#e8dcc8]/35 hover:text-[#e8dcc8]/70 transition"
                >
                  Сбросить вердикт
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
