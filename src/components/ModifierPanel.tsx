import { useEffect, useState } from 'react';
import { modifiersForRound } from '../shared/modifiers.mjs';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import type { ModifierConfig, RoomModifier, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  roundIndex: number;
  modifier: RoomModifier | null;
  questionValue: number;
  disabled: boolean;
  onApply: (id: string, config: ModifierConfig) => void;
}

export default function ModifierPanel({
  teams,
  roundIndex,
  modifier,
  questionValue,
  disabled,
  onApply,
}: Props) {
  const options = modifiersForRound(roundIndex);
  const [selectedId, setSelectedId] = useState(modifier?.id || '');
  const [teamId, setTeamId] = useState(modifier?.teamId || teams[0]?.id || '');
  const [teamId2, setTeamId2] = useState(
    modifier?.teamId2 || teams[1]?.id || teams[0]?.id || '',
  );
  const [amount, setAmount] = useState(String(modifier?.amount ?? questionValue));

  useEffect(() => {
    setSelectedId(modifier?.id || '');
    setTeamId(modifier?.teamId || teams[0]?.id || '');
    setTeamId2(modifier?.teamId2 || teams[1]?.id || teams[0]?.id || '');
    setAmount(String(modifier?.amount ?? questionValue));
  }, [modifier?.id, modifier?.teamId, modifier?.teamId2, modifier?.amount, questionValue]);

  const selected = options.find((option) => option.id === selectedId);
  const needsTeam = selected?.target === 'team' || selected?.target === 'teams';
  const needsSecondTeam = selected?.target === 'teams';
  const needsAmount = selectedId === 'ask_points' || selectedId === 'auction';
  const teamName = (id: string | null) => teams.find((team) => team.id === id)?.name || id || '';

  const invalidAmount = needsAmount && (
    !Number.isFinite(Number(amount)) ||
    (selectedId === 'auction' ? Number(amount) <= 0 : Number(amount) === 0)
  );
  const canApply = !disabled && !invalidAmount &&
    (!needsTeam || Boolean(teamId)) &&
    (!needsSecondTeam || (Boolean(teamId2) && teamId2 !== teamId)) &&
    (selectedId !== '' || Boolean(modifier));

  const apply = () => {
    if (!selectedId) {
      onApply('none', {});
      return;
    }
    onApply(selectedId, {
      ...(needsTeam ? { teamId } : {}),
      ...(needsSecondTeam ? { teamId2 } : {}),
      ...(needsAmount ? { amount: Number(amount) } : {}),
    });
  };

  return (
    <div className="mb-4 rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-[#c9a84c] text-sm font-black uppercase tracking-wider">
          🎭 Модификатор · раунд {roundIndex + 1}
        </div>
        {modifier?.applied && <span className="text-green-400 text-xs font-bold">✓ применён</span>}
      </div>

      {modifier && (
        <div className="mb-3 rounded-xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-3">
          <div className="text-[#e8dcc8] font-bold">
            {modifier.emoji} {modifier.name}
          </div>
          <div className="text-[#e8dcc8]/65 text-xs mt-1 leading-relaxed">{modifier.description}</div>
          {(modifier.teamId || modifier.teamId2) && (
            <div className="text-[#c9a84c]/75 text-xs mt-1">
              {modifier.teamId ? `Команда: ${teamName(modifier.teamId)}` : ''}
              {modifier.teamId2 ? ` · Вторая: ${teamName(modifier.teamId2)}` : ''}
              {modifier.amount !== null ? ` · Сумма: ${modifier.amount}` : ''}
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

        {needsTeam && (
          <label className="text-xs text-[#e8dcc8]/50">
            <span className="block mb-1">Команда</span>
            <select
              value={teamId}
              disabled={disabled}
              onChange={(event) => setTeamId(event.target.value)}
              className="w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-lg px-2 py-2 text-[#e8dcc8] text-sm disabled:opacity-50"
            >
              {fixedSlotOrder(teams).map((team) => <option key={team.id} value={team.id}>{team.emoji} {team.name}</option>)}
            </select>
          </label>
        )}

        {needsSecondTeam && (
          <label className="text-xs text-[#e8dcc8]/50">
            <span className="block mb-1">Вторая команда</span>
            <select
              value={teamId2}
              disabled={disabled}
              onChange={(event) => setTeamId2(event.target.value)}
              className="w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-lg px-2 py-2 text-[#e8dcc8] text-sm disabled:opacity-50"
            >
              {fixedSlotOrder(teams).map((team) => <option key={team.id} value={team.id}>{team.emoji} {team.name}</option>)}
            </select>
          </label>
        )}

        {needsAmount && (
          <label className="text-xs text-[#e8dcc8]/50">
            <span className="block mb-1">{selectedId === 'auction' ? 'Ставка аукциона' : 'Сумма очков (+ или −)'}</span>
            <input
              type="number"
              value={amount}
              disabled={disabled}
              onChange={(event) => setAmount(event.target.value)}
              className="w-full bg-[#0d2818] border border-[#c9a84c]/30 rounded-lg px-2 py-2 text-[#c9a84c] text-sm disabled:opacity-50"
            />
          </label>
        )}
      </div>

      {selected && !modifier && (
        <p className="text-[#e8dcc8]/55 text-xs mt-2 leading-relaxed">{selected.description}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button
          onClick={apply}
          disabled={!canApply}
          className="px-4 py-2 rounded-lg bg-[#c9a84c]/20 border border-[#c9a84c]/40 text-[#c9a84c] text-sm font-bold disabled:opacity-30 hover:bg-[#c9a84c]/30 transition"
        >
          {selectedId ? 'Применить модификатор' : 'Убрать модификатор'}
        </button>
        {disabled && (
          <span className="text-[#e8dcc8]/40 text-[11px]">
            {modifier?.applied ? 'Мгновенный эффект уже применён' : 'После начала ответа модификатор зафиксирован'}
          </span>
        )}
      </div>
    </div>
  );
}
