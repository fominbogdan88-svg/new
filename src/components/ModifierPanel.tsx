import { useState } from 'react';
import type { RoomModifier, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  modifier: RoomModifier | null;
  onResolveAskPoints: (decision: 'award' | 'none', amount?: number) => void;
}

/** Host controls for a replacement modifier. Presets are never selected here. */
export default function ModifierPanel({ teams, modifier, onResolveAskPoints }: Props) {
  const [hostAmount, setHostAmount] = useState('');
  if (!modifier) return null;

  const teamName = (id: string | null) => teams.find((team) => team.id === id)?.name || id || '';
  const isAskPoints = modifier.id === 'ask_points';
  const pending = isAskPoints && modifier.resolution !== 'awarded' && modifier.resolution !== 'none';
  const requestTeam = modifier.teamId ? teamName(modifier.teamId) : null;
  const canResolve = Boolean(modifier.teamId && modifier.revealed);
  const numericAmount = Number(hostAmount);
  const validAmount = hostAmount.trim() !== '' && Number.isFinite(numericAmount) &&
    Number.isSafeInteger(Math.round(numericAmount));

  return (
    <div className="mb-4 rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[#c9a84c] text-sm font-black uppercase tracking-wider">
          🎭 Модификатор замещает вопрос
        </div>
        <span className={`text-xs font-bold ${modifier.applied ? 'text-green-400' : 'text-[#c9a84c]/70'}`}>
          {modifier.applied ? '✓ применён' : modifier.revealed ? 'ожидает действия' : 'ожидает кнопки'}
        </span>
      </div>

      <div className="rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3">
        <div className="text-[#e8dcc8] font-bold">
          {modifier.emoji} {modifier.name}
        </div>
        <div className="text-[#e8dcc8]/65 text-xs mt-1 leading-relaxed">{modifier.description}</div>
        {modifier.teamId && (
          <div className="text-[#c9a84c]/75 text-xs mt-1">
            Первая команда: {requestTeam}
            {modifier.id === 'gift' && modifier.amount !== null ? ` · подарок: +${modifier.amount}` : ''}
            {modifier.id === 'auction' && modifier.betPlaced ? ` · ставка: ${modifier.amount}` : ''}
          </div>
        )}
      </div>

      {modifier.id === 'auction' && (
        <div className="mt-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3 text-sm text-[#e8dcc8]/70">
          {!modifier.revealed
            ? 'Ожидаем первую кнопку. Обычный вопрос пока скрыт.'
            : !modifier.betPlaced
              ? `${requestTeam} вводит ставку не больше своего текущего счёта.`
              : `Ставка ${modifier.amount} принята. Вопрос открыт; верно = +${modifier.amount}, неверно = −${modifier.amount}.`}
        </div>
      )}

      {modifier.id === 'gifts' && (
        <div className="mt-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3 text-sm text-[#e8dcc8]/70">
          Это только сообщение для ведущего: подарки выдаются вручную, счёт не меняется.
        </div>
      )}

      {isAskPoints && (
        <div className="mt-3 rounded-xl border border-[#c9a84c]/20 bg-[#0d2818]/60 p-3">
          {pending ? (
            <>
              <div className="text-sm text-[#e8dcc8]/75">
                {!requestTeam
                  ? 'Ожидаем первой кнопки и просьбы команды.'
                  : modifier.requested
                    ? `${requestTeam} просит очки${modifier.requestedAmount !== null && modifier.requestedAmount !== undefined ? ` (${modifier.requestedAmount > 0 ? '+' : ''}${modifier.requestedAmount})` : ''}.`
                    : `${requestTeam} готов просить очки у ведущего.`}
              </div>
              <label className="mt-3 block text-xs text-[#e8dcc8]/55">
                <span className="mb-1 block">Сумма перевода ведущего (любая целая сумма)</span>
                <input
                  type="number"
                  step={1}
                  value={hostAmount}
                  onChange={(event) => setHostAmount(event.target.value)}
                  placeholder="Например: 250 или -250"
                  className="w-full rounded-lg border border-[#c9a84c]/40 bg-[#0d2818] px-3 py-2 text-[#c9a84c] text-lg font-black focus:outline-none focus:border-[#c9a84c]"
                  aria-label="Сумма перевода очков ведущим"
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canResolve || !validAmount}
                  onClick={() => onResolveAskPoints('award', Math.round(numericAmount))}
                  className="rounded-lg border border-green-400/40 bg-green-500/15 px-3 py-2 text-sm font-bold text-green-300 disabled:opacity-30"
                >
                  Перевести
                </button>
                <button
                  type="button"
                  disabled={!canResolve}
                  onClick={() => onResolveAskPoints('none')}
                  className="rounded-lg border border-[#c9a84c]/40 bg-[#c9a84c]/10 px-3 py-2 text-sm font-bold text-[#c9a84c] disabled:opacity-30"
                >
                  Отклонить
                </button>
              </div>
              <p className="mt-2 text-xs text-[#e8dcc8]/45">
                Сумма запроса команды не ограничивает ведущего. При отклонении счёт не изменится.
              </p>
            </>
          ) : (
            <div className="text-sm font-bold text-[#c9a84c]">
              {modifier.resolution === 'awarded'
                ? `✓ Ведущий перевёл ${(modifier.amount ?? 0) >= 0 ? '+' : ''}${modifier.amount ?? 0} очков`
                : '✓ Перевод отклонён — счёт не изменён'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
