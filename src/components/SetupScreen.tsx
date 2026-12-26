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
      <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-3xl p-8 md:p-12 max-w-2xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up">
        {/* Logo & Title */}
        <div className="text-center mb-10">
          <div className="relative inline-block mb-6">
            <TreePine className="w-16 h-16 text-green-500 mx-auto animate-float" />
            <div className="absolute -top-1 left-1/2 -translate-x-1/2">
              <Sparkles className="w-5 h-5 text-yellow-400 animate-pulse" />
            </div>
          </div>
          <h1 className="text-5xl md:text-6xl font-black text-[#c9a84c] mb-3 tracking-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
            СВОЯ ИГРА
          </h1>
          <div className="flex items-center justify-center gap-2 text-[#e8dcc8] text-lg">
            <span>🎄</span>
            <span>Новогодний квест</span>
            <span>🎄</span>
          </div>
          <p className="text-[#e8dcc8]/40 text-sm mt-2">2 раунда + финал</p>
        </div>

        {/* Team Count */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2 text-[#e8dcc8]">
              <Users className="w-5 h-5 text-[#c9a84c]" />
              <span className="text-lg font-semibold">Количество команд:</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setTeamCount(Math.max(2, teamCount - 1))}
                className="w-11 h-11 rounded-full bg-[#c9a84c]/15 border border-[#c9a84c]/30 text-[#c9a84c] flex items-center justify-center hover:bg-[#c9a84c]/25 transition-all hover:scale-110 active:scale-95"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="text-4xl font-bold text-[#c9a84c] w-10 text-center tabular-nums">
                {teamCount}
              </span>
              <button
                onClick={() => setTeamCount(Math.min(8, teamCount + 1))}
                className="w-11 h-11 rounded-full bg-[#c9a84c]/15 border border-[#c9a84c]/30 text-[#c9a84c] flex items-center justify-center hover:bg-[#c9a84c]/25 transition-all hover:scale-110 active:scale-95"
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
                className="flex-1 bg-[#0d2818]/60 border border-[#c9a84c]/25 rounded-xl px-4 py-3.5 text-[#e8dcc8] placeholder-[#e8dcc8]/30 focus:outline-none focus:border-[#c9a84c]/60 focus:bg-[#0d2818]/80 transition-all text-lg"
                placeholder={`Название команды ${i + 1}`}
              />
            </div>
          ))}
        </div>

        {/* Start Button */}
        <button
          onClick={handleStart}
          className="w-full bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-bold text-xl py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-lg shadow-[#c9a84c]/20 flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98]"
        >
          <Play className="w-6 h-6" />
          Начать игру!
        </button>
      </div>
    </div>
  );
}
