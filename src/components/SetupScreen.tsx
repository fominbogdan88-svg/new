import { useState } from 'react';
import { Team, TEAM_COLORS } from '../types';
import { Users, Plus, Minus, Play, Sparkles, TreePine } from 'lucide-react';

interface Props {
  onStart: (teams: Team[]) => void;
}

export default function SetupScreen({ onStart }: Props) {
  const [teamCount, setTeamCount] = useState(3);
  const [teamNames, setTeamNames] = useState<string[]>(
    Array.from({ length: 8 }, (_, i) => `Команда ${i + 1}`)
  );

  const handleNameChange = (index: number, name: string) => {
    const newNames = [...teamNames];
    newNames[index] = name;
    setTeamNames(newNames);
  };

  const handleStart = () => {
    const teams: Team[] = Array.from({ length: teamCount }, (_, i) => ({
      id: i,
      name: teamNames[i] || `Команда ${i + 1}`,
      emoji: ['🦊', '⚡', '🐼'][i % 3],
      score: 0,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
      finalBet: 0,
      finalAnswer: '',
      claimed: false,
      manuallyScored: false,
      connected: false,
    }));
    onStart(teams);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-[var(--surface-2)]/90 backdrop-blur-md rounded-3xl p-8 md:p-12 max-w-2xl w-full border-2 border-[var(--gold)]/40 shadow-2xl animate-slide-up">
        {/* Logo & Title */}
        <div className="text-center mb-10">
          <div className="relative inline-block mb-6">
            <TreePine className="w-16 h-16 text-green-500 mx-auto animate-float" />
            <div className="absolute -top-1 left-1/2 -translate-x-1/2">
              <Sparkles className="w-5 h-5 text-yellow-400 animate-pulse" />
            </div>
          </div>
          <h1 className="text-5xl md:text-6xl font-black text-[var(--gold)] mb-3 tracking-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
            СВОЯ ИГРА
          </h1>
          <div className="flex items-center justify-center gap-2 text-[var(--cream)] text-lg">
            <span>🎄</span>
            <span>Новогодний квест</span>
            <span>🎄</span>
          </div>
          <p className="text-[var(--cream)]/40 text-sm mt-2">3 раунда + финал</p>
        </div>

        {/* Team Count */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2 text-[var(--cream)]">
              <Users className="w-5 h-5 text-[var(--gold)]" />
              <span className="text-lg font-semibold">Количество команд:</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setTeamCount(Math.max(2, teamCount - 1))}
                className="w-11 h-11 rounded-full bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold)] flex items-center justify-center hover:bg-[var(--gold)]/25 transition-all hover:scale-110 active:scale-95"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="text-4xl font-bold text-[var(--gold)] w-10 text-center tabular-nums">
                {teamCount}
              </span>
              <button
                onClick={() => setTeamCount(Math.min(8, teamCount + 1))}
                className="w-11 h-11 rounded-full bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold)] flex items-center justify-center hover:bg-[var(--gold)]/25 transition-all hover:scale-110 active:scale-95"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Team Names */}
        <div className="space-y-3 mb-10">
          {Array.from({ length: teamCount }, (_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 animate-fade-in"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div
                className="w-10 h-10 rounded-full flex-shrink-0 shadow-lg flex items-center justify-center text-white font-bold text-sm"
                style={{ backgroundColor: TEAM_COLORS[i % TEAM_COLORS.length] }}
              >
                {i + 1}
              </div>
              <input
                type="text"
                value={teamNames[i]}
                onChange={(e) => handleNameChange(i, e.target.value)}
                className="flex-1 bg-[var(--surface)]/60 border border-[var(--gold)]/25 rounded-xl px-4 py-3.5 text-[var(--cream)] placeholder-[var(--cream)]/30 focus:outline-none focus:border-[var(--gold)]/60 focus:bg-[var(--surface)]/80 transition-all text-lg"
                placeholder={`Название команды ${i + 1}`}
              />
            </div>
          ))}
        </div>

        {/* Start Button */}
        <button
          onClick={handleStart}
          className="w-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold-deep)] text-[var(--surface-2)] font-bold text-xl py-4 rounded-xl hover:from-[var(--gold-deep)] hover:to-[#e8b400] transition-all shadow-lg shadow-[var(--gold)]/20 flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98]"
        >
          <Play className="w-6 h-6" />
          Начать игру!
        </button>
      </div>
    </div>
  );
}
