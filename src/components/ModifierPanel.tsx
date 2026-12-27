import { useEffect, useState } from 'react';
import { modifiersForRound } from '../shared/modifiers.mjs';
import type { ModifierConfig, RoomModifier, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  roundIndex: number;
  modifier: RoomModifier | null;
  disabled: boolean;
  onApply: (id: string, config: ModifierConfig) => void;
}

/** Select a question rule; the engine assigns its target on the first buzz. */
export default function ModifierPanel({
  teams,
  roundIndex,
  modifier,
  disabled,
  onApply,
}: Props) {
  const options = modifiersForRound(roundIndex).filter((item) => !item.event);
  const [selectedId, setSelectedId] = useState(modifier?.id || '');
  const [amount, setAmount] = useState(String(modifier?.amount ?? 100));

  useEffect(() => {
    setSelectedId(modifier?.id || '');
    setAmount(String(modifier?.amount ?? 100));
  }, [modifier?.id, modifier?.applied]);

  const selected = options.find((option) => option.id === selectedId);
  const needsAmount = selectedId === 'ask_points';
  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount !== 0;
  const canApply = !disabled && (selectedId === '' || !needsAmount || validAmount);
  const teamName = (id: string | null) => teams.find((team) => team.id === id)?.name || id || '';

  const apply = () => {
    if (!selectedId) {
      onApply('none', {});
      return;
    }
    onApply(selectedId, needsAmount ? { amount: Math.round(numericAmount) } : {});
  };

  return (
    <div className="mb-4 rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[#c9a84c] text-sm font-black uppercase tracking-wider">
          🎭 Модификатор · раунд {roundIndex + 1}
        </div>
        {modifier && (
          <span className={`text-xs font-bold ${modifier.applied ? 'text-green-400' : 'text-[#c9a84c]/70'}`}>
            {modifier.applied ? '✓ применён' : 'ожидает кнопки'}
          </span>
        )}
      </div>

      {modifier && (
        <div className="mb-3 rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3">
          <div className="text-[#e8dcc8] font-bold">
            {modifier.emoji} {modifier.name}
          </div>
          <div className="text-[#e8dcc8]/65 text-xs mt-1 leading-relaxed">{modifier.description}</div>
          {modifier.teamId && (
            <div className="text-[#c9a84c]/75 text-xs mt-1">
              Первый на кнопке: {teamName(modifier.teamId)}
              {modifier.amount !== null ? ` · сумма: ${modifier.amount}` : ''}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-[#e8dcc8]/50">
          <span className="block mb-1">Модификатор</span>
          <select
            value={selectedId}
            disabled={disabled}
            onChange={(event) => setSelectedId(event.target.value)}
            className="w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-lg px-2 py-2 text-[#e8dcc8] text-sm disabled:opacity-50"
          >
            <option value="">Без модификатора</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.emoji} {option.name} · {option.level}
              </option>
            ))}
          </select>
        </label>

        {needsAmount && (
          <label className="text-xs text-[#e8dcc8]/50">
            <span className="block mb-1">Сумма очков (+ или −)</span>
            <input
              type="number"
              value={amount}
              disabled={disabled}
              onChange={(event) => setAmount(event.target.value)}
              className="w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-lg px-2 py-2 text-[#c9a84c] text-sm disabled:opacity-50"
              aria-label="Сумма очков для модификатора"
            />
          </label>
        )}
      </div>

      {selected && (
        <p className="text-[#e8dcc8]/55 text-xs mt-2 leading-relaxed">{selected.description}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button
          type="button"
          onClick={apply}
          disabled={!canApply}
          className="px-4 py-2 rounded-lg bg-[#c9a84c]/20 border border-[#c9a84c]/40 text-[#c9a84c] text-sm font-bold disabled:opacity-30 hover:bg-[#c9a84c]/30 transition"
        >
          {selectedId ? 'Задать модификатор' : 'Убрать модификатор'}
        </button>
        <span className="text-[#e8dcc8]/40 text-[11px]">
          {disabled ? 'После первой кнопки модификатор зафиксирован' : 'Эффект применится первому нажавшему кнопку'}
        </span>
      </div>
    </div>
  );
}
