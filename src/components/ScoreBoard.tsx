import { useState } from 'react';
import { Team } from '../types';
import { Plus, Minus, Trophy, Edit3 } from 'lucide-react';

interface Props {
  teams: Team[];
  onScoreChange: (teamId: number, delta: number) => void;
  compact?: boolean;
}

export default function ScoreBoard({ teams, onScoreChange, compact }: Props) {
  const sortedTeams = [...teams].sort((a, b) => b.score - a.score);
  const [editingTeam, setEditingTeam] = useState<number | null>(null);
  const [customDelta, setCustomDelta] = useState('');

  const handleCustomScore = (teamId: number) => {
    const delta = parseInt(customDelta);
    if (!isNaN(delta) && delta !== 0) {
      onScoreChange(teamId, delta);
    }
    setEditingTeam(null);
    setCustomDelta('');
  };

  if (compact) {
    return (
      <div className="flex flex-wrap gap-1.5 justify-center">
        {sortedTeams.map((team, idx) => (
          <div
            key={team.id}
            className="flex items-center gap-1.5 bg-[#0d2818]/80 rounded-lg px-2.5 py-1.5 border border-[#c9a84c]/15 backdrop-blur-sm"
          >
            {idx === 0 && <Trophy className="w-3.5 h-3.5 text-[#c9a84c]" />}
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: team.color }} />
            <span className="text-[#e8dcc8] text-xs font-medium max-w-[80px] truncate">{team.name}</span>
            <span className="text-[#c9a84c] font-bold text-xs tabular-nums">{team.score}</span>
            <div className="flex gap-0.5">
              <button
                onClick={() => onScoreChange(team.id, -50)}
                className="w-5 h-5 rounded bg-red-900/40 text-red-400 flex items-center justify-center hover:bg-red-800/50 transition text-[10px]"
              >
                <Minus className="w-2.5 h-2.5" />
              </button>
              <button
                onClick={() => onScoreChange(team.id, 50)}
                className="w-5 h-5 rounded bg-green-900/40 text-green-400 flex items-center justify-center hover:bg-green-800/50 transition text-[10px]"
              >
                <Plus className="w-2.5 h-2.5" />
              </button>
              <button
                onClick={() => {
                  setEditingTeam(editingTeam === team.id ? null : team.id);
                  setCustomDelta('');
                }}
                className="w-5 h-5 rounded bg-[#c9a84c]/15 text-[#c9a84c]/60 flex items-center justify-center hover:bg-[#c9a84c]/25 transition"
              >
                <Edit3 className="w-2.5 h-2.5" />
              </button>
            </div>
            {editingTeam === team.id && (
              <div className="flex gap-1 items-center">
                <input
                  type="number"
                  value={customDelta}
                  onChange={(e) => setCustomDelta(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCustomScore(team.id)}
                  placeholder="±"
                  autoFocus
                  className="w-14 bg-[#0d2818] border border-[#c9a84c]/30 rounded px-1.5 py-0.5 text-[#c9a84c] font-mono text-xs text-center focus:outline-none focus:border-[#c9a84c]"
                />
                <button
                  onClick={() => handleCustomScore(team.id)}
                  className="w-5 h-5 rounded bg-[#c9a84c]/20 text-[#c9a84c] flex items-center justify-center hover:bg-[#c9a84c]/30 transition text-xs"
                >
                  ✓
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-2xl p-4 border border-[#c9a84c]/30">
      <h3 className="text-[#c9a84c] font-bold text-center mb-3 text-lg flex items-center justify-center gap-2">
        <Trophy className="w-5 h-5" /> Счёт
      </h3>
      <div className="space-y-2">
        {sortedTeams.map((team, idx) => (
          <div
            key={team.id}
            className="flex items-center gap-3 bg-[#0d2818]/60 rounded-xl px-3 py-2"
          >
            <span className="text-[#c9a84c]/60 font-bold text-sm w-5">
              {idx + 1}.
            </span>
            <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: team.color }} />
            <span className="text-[#e8dcc8] font-medium flex-1 truncate">{team.name}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onScoreChange(team.id, -50)}
                className="w-7 h-7 rounded-lg bg-red-900/40 text-red-300 flex items-center justify-center hover:bg-red-800/50 transition"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-[#c9a84c] font-bold text-lg min-w-[60px] text-center tabular-nums">
                {team.score}
              </span>
              <button
                onClick={() => onScoreChange(team.id, 50)}
                className="w-7 h-7 rounded-lg bg-green-900/40 text-green-300 flex items-center justify-center hover:bg-green-800/50 transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
