import { useState } from 'react';
import { Edit3, Minus, Plus, Trophy } from 'lucide-react';
import { Team } from '../types';
import { rankForScore } from '../utils/ranking';
import { fixedTeamOrder } from '../shared/team-order.mjs';
import { isTeamWithResult, totalScore } from '../shared/results.mjs';

interface Props {
  teams: Team[];
  /** Без обработчика табло только показывает очки (общий экран). */
  onScoreChange?: (teamId: number, delta: number) => void;
  compact?: boolean;
  sharedAmount?: boolean;
}

const statusFor = (team: Team) => !team.claimed
  ? team.manuallyScored || totalScore(team) !== 0 ? 'начислено вручную' : 'свободно'
  : team.connected ? 'на связи' : 'отключена';

export default function ScoreBoard({ teams, onScoreChange, compact = false, sharedAmount = false }: Props) {
  const [amount, setAmount] = useState('100');
  const parsedAmount = Number(amount);
  const scoreStep = sharedAmount
    ? Number.isFinite(parsedAmount)
      ? Math.min(Math.abs(Math.round(parsedAmount)), 1_000_000)
      : 0
    : 50;
  // Фиксированный порядок: слева команда 3, в центре 2, справа 1.
  // Очки используются только для рангов, а не для расположения карточек.
  const orderedTeams = fixedTeamOrder(teams);
  const rankedTeams = orderedTeams.filter(isTeamWithResult);
  const [editingTeam, setEditingTeam] = useState<number | null>(null);
  const [customDelta, setCustomDelta] = useState('');

  const closeEditor = () => {
    setEditingTeam(null);
    setCustomDelta('');
  };

  const applyCustomDelta = (teamId: number) => {
    const delta = Number(customDelta);
    if (Number.isFinite(delta) && delta !== 0) onScoreChange?.(teamId, Math.round(delta));
    closeEditor();
  };

  const controls = (team: Team) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex gap-1">
        <button
          type="button"
          disabled={!scoreStep}
          onClick={() => onScoreChange?.(team.id, -scoreStep)}
          className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-red-900/40 px-1.5 text-xs font-bold text-red-300 hover:bg-red-800/50 disabled:opacity-30"
          title={`Снять ${scoreStep} очков`}
          aria-label={`${team.name}: снять ${scoreStep}`}
        ><Minus className="h-3.5 w-3.5" />{sharedAmount && scoreStep}</button>
        <button
          type="button"
          disabled={!scoreStep}
          onClick={() => onScoreChange?.(team.id, scoreStep)}
          className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-green-900/40 px-1.5 text-xs font-bold text-green-300 hover:bg-green-800/50 disabled:opacity-30"
          title={`Прибавить ${scoreStep} очков`}
          aria-label={`${team.name}: прибавить ${scoreStep}`}
        ><Plus className="h-3.5 w-3.5" />{sharedAmount && scoreStep}</button>
        <button
          type="button"
          onClick={() => { setEditingTeam(editingTeam === team.id ? null : team.id); setCustomDelta(''); }}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#c9a84c]/15 text-[#c9a84c]/70 hover:bg-[#c9a84c]/25"
          title="Изменить на произвольную сумму"
          aria-label={`${team.name}: изменить счёт`}
        ><Edit3 className="h-3.5 w-3.5" /></button>
      </div>
      {editingTeam === team.id && (
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={customDelta}
            onChange={(event) => setCustomDelta(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyCustomDelta(team.id);
              if (event.key === 'Escape') closeEditor();
            }}
            placeholder="± сумма"
            autoFocus
            className="w-24 rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-2 py-1 text-center font-mono text-xs text-[#c9a84c]"
          />
          <button
            type="button"
            onClick={() => applyCustomDelta(team.id)}
            className="rounded-lg bg-[#c9a84c]/20 px-2 py-1 text-xs font-bold text-[#c9a84c]"
          >✓</button>
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <div className="grid grid-cols-3 gap-2" aria-label="Очки и места команд: слева команда 3, в центре команда 2, справа команда 1">
        {orderedTeams.map((team) => {
          const rank = isTeamWithResult(team) ? rankForScore(rankedTeams, team.score) : null;
          const status = statusFor(team);
          return (
            <div key={team.id} className={`min-w-0 rounded-2xl border bg-[#0d2818]/90 px-3 py-2 shadow-lg backdrop-blur ${rank === 1 && totalScore(team) > 0 ? 'border-[#f1d67f]/70' : 'border-[#c9a84c]/20'}`}
              style={{ borderTop: `3px solid ${team.color}` }}>
              <div className="flex items-center gap-2">
                <span className="flex h-6 min-w-6 items-center justify-center rounded-lg bg-[#c9a84c]/15 px-1 text-xs font-black text-[#c9a84c]">
                  {rank ? `#${rank}` : '—'}
                </span>
                {rank === 1 && <Trophy className="h-3.5 w-3.5 shrink-0 text-[#c9a84c]" />}
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${team.claimed && team.connected ? 'bg-green-400' : 'bg-gray-500'}`}
                  title={status}
                />
                <span aria-hidden="true">{team.emoji}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#e8dcc8]">{team.name}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black tabular-nums text-[#c9a84c]">{totalScore(team)}</span>
                  <span className="text-[10px] uppercase text-[#e8dcc8]/40">очк.</span>
                </div>
                {onScoreChange && controls(team)}
              </div>
              {onScoreChange && (
                <div className={`mt-1 text-[10px] ${team.claimed && team.connected ? 'text-green-400/70' : 'text-[#e8dcc8]/35'}`}>
                  {status}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-3 sm:p-4">
      <h3 className="mb-3 flex items-center justify-center gap-2 text-lg font-bold text-[#c9a84c]">
        <Trophy className="h-5 w-5" /> Места и очки
      </h3>
      {sharedAmount && (
        <label className="mb-3 flex items-center justify-center gap-2 text-sm text-[#e8dcc8]/60">
          Сколько баллов
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={1_000_000}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="w-28 rounded-lg border border-[#c9a84c]/40 bg-[#0d2818] px-3 py-2 text-center font-bold text-[#e8dcc8]"
          />
        </label>
      )}
      <div className="space-y-2">
        {orderedTeams.map((team) => {
          const rank = isTeamWithResult(team) ? rankForScore(rankedTeams, team.score) : null;
          const status = statusFor(team);
          return (
            <div key={team.id} className="rounded-xl bg-[#0d2818]/70 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-8 text-center font-black text-[#c9a84c]">{rank ? `#${rank}` : '—'}</span>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base" style={{ borderColor: team.color }}>{team.emoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-[#e8dcc8]">{team.name}</div>
                  <div className={`text-xs ${team.claimed && team.connected ? 'text-green-400' : 'text-[#e8dcc8]/40'}`}>
                    {status}
                  </div>
                </div>
                <div className="min-w-[80px] text-right">
                  <span className="text-2xl font-black tabular-nums text-[#c9a84c]">{totalScore(team)}</span>
                  <span className="ml-1 text-[10px] uppercase text-[#e8dcc8]/40">очк.</span>
                </div>
                {onScoreChange && controls(team)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
