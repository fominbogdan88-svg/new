import { Check, X, Eye, EyeOff, Trophy, Star, Crown, Zap } from 'lucide-react';
import Confetti from './Confetti';
import type { FinalTheme, RoomTeam } from '../types';
import { toUiTeams } from '../types';

export function FinalThemeSelection({
  themes,
  onSelect,
}: {
  themes: FinalTheme[];
  onSelect: (index: number) => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-3xl p-8 md:p-12 max-w-3xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up">
        <div className="text-center mb-8">
          <Star className="w-14 h-14 text-[#c9a84c] mx-auto mb-4 animate-float" />
          <h1 className="text-4xl md:text-5xl font-black text-[#c9a84c] mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
            ФИНАЛ
          </h1>
          <p className="text-[#e8dcc8]/70 text-lg">Выберите тему финального вопроса</p>
        </div>
        <div className="grid gap-3">
          {themes.map((t, i) => (
            <button
              key={t.theme}
              onClick={() => onSelect(i)}
              className="flex items-center gap-4 bg-[#0d2818]/70 hover:bg-[#c9a84c]/15 border border-[#c9a84c]/25 hover:border-[#c9a84c] rounded-2xl p-5 text-left transition-all hover:scale-[1.01]"
            >
              <span className="w-10 h-10 rounded-xl bg-[#c9a84c]/15 text-[#c9a84c] flex items-center justify-center font-black text-lg flex-shrink-0">
                {i + 1}
              </span>
              <span className="text-[#e8dcc8] font-bold text-lg flex-1">{t.theme}</span>
              <span className="text-[#c9a84c]/60 text-xs uppercase tracking-wider">Выбрать →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FinalBetting({
  teams,
  onOpenQuestion,
}: {
  teams: RoomTeam[];
  onOpenQuestion: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-3xl p-8 md:p-12 max-w-2xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up">
        <div className="text-center mb-8">
          <Zap className="w-14 h-14 text-[#c9a84c] mx-auto mb-4 animate-float" />
          <h1 className="text-4xl md:text-5xl font-black text-[#c9a84c] mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
            Ставки
          </h1>
          <p className="text-[#e8dcc8]/70 text-lg">Команды ставят очки со своих телефонов</p>
          <p className="text-[#e8dcc8]/40 text-sm mt-2">Ставка: от 0 до текущего счёта</p>
        </div>

        <div className="space-y-3 mb-8">
          {teams.map((team) => (
            <div
              key={team.id}
              className="flex items-center gap-3 bg-[#0d2818]/60 rounded-xl p-4 border border-[#c9a84c]/15"
            >
              <span className="text-2xl">{team.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[#e8dcc8] font-medium truncate">{team.name}</div>
                <div className="text-[#c9a84c]/50 text-sm">
                  Счёт: <span className="font-bold text-[#c9a84c]">{team.score}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[#e8dcc8]/40 text-[10px] uppercase tracking-wider">ставка</div>
                <div className={`text-2xl font-black tabular-nums ${team.bet > 0 ? 'text-[#c9a84c]' : 'text-[#e8dcc8]/25'}`}>
                  {team.bet}
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={onOpenQuestion}
          className="w-full bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-black text-xl py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-lg shadow-[#c9a84c]/20 hover:scale-[1.02] active:scale-[0.98]"
        >
          🎯 Открыть финальный вопрос
        </button>
      </div>
    </div>
  );
}

export function FinalQuestionView({
  finalQ,
  teams,
  showAnswer,
  onReveal,
  onVerdict,
  onFinish,
}: {
  finalQ: FinalTheme;
  teams: RoomTeam[];
  showAnswer: boolean;
  onReveal: () => void;
  onVerdict: (teamId: string, verdict: 'correct' | 'wrong' | null) => void;
  onFinish: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-gradient-to-b from-[#1a3a2a] to-[#0d2818] backdrop-blur-md rounded-3xl p-6 md:p-10 max-w-3xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up max-h-[95vh] overflow-y-auto">
        <div className="text-center mb-6">
          <span className="inline-block px-4 py-1 rounded-full bg-[#c9a84c]/10 border border-[#c9a84c]/20 text-[#c9a84c]/80 text-sm uppercase tracking-wider mb-3">
            Финал · {finalQ.theme}
          </span>
          <h1 className="text-3xl md:text-4xl font-black text-[#c9a84c]" style={{ fontFamily: "'Playfair Display', serif" }}>
            Финальный вопрос
          </h1>
        </div>

        <div className="bg-[#0d2818]/60 rounded-2xl p-6 md:p-8 mb-6 border border-[#c9a84c]/15">
          <p className="text-[#e8dcc8] text-xl md:text-2xl text-center leading-relaxed">{finalQ.question}</p>
        </div>

        <div className="space-y-3 mb-6">
          <p className="text-[#e8dcc8]/40 text-sm text-center uppercase tracking-wider">Ответы команд — проверьте каждый</p>
          {teams.map((team) => {
            const res = team.finalVerdict;
            return (
              <div
                key={team.id}
                className={`flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl p-3 border transition-all ${
                  res === 'correct'
                    ? 'border-green-500/40 bg-green-900/20'
                    : res === 'wrong'
                      ? 'border-red-500/40 bg-red-900/20'
                      : 'border-[#c9a84c]/10 bg-[#0d2818]/60'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xl">{team.emoji}</span>
                  <span className="text-[#e8dcc8] font-medium text-sm truncate">
                    {team.name} <span className="text-[#c9a84c]/50 text-xs">(ставка: {team.bet})</span>
                  </span>
                </div>
                <div className="flex-1 text-sm text-[#e8dcc8]/70 sm:px-3 truncate">
                  {team.answer ? `«${team.answer}»` : <span className="opacity-35">ответ не отправлен</span>}
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => onVerdict(team.id, res === 'wrong' ? null : 'wrong')}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                      res === 'wrong'
                        ? 'bg-red-600 text-white scale-110 shadow-lg shadow-red-600/30'
                        : 'bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20'
                    }`}
                    title="Неправильно"
                  ><X className="w-4 h-4" /></button>
                  <button
                    onClick={() => onVerdict(team.id, res === 'correct' ? null : 'correct')}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                      res === 'correct'
                        ? 'bg-green-600 text-white scale-110 shadow-lg shadow-green-600/30'
                        : 'bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/20'
                    }`}
                    title="Правильно"
                  ><Check className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="text-center mb-6">
          <button
            onClick={onReveal}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#c9a84c]/15 border border-[#c9a84c]/30 text-[#c9a84c] font-semibold hover:bg-[#c9a84c]/25 transition-all"
          >
            {showAnswer ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            {showAnswer ? 'Скрыть ответ' : 'Показать правильный ответ'}
          </button>
          {showAnswer && (
            <div className="mt-4 bg-gradient-to-r from-[#c9a84c]/10 to-[#daa520]/10 border border-[#c9a84c]/30 rounded-xl p-5 animate-slide-up">
              <p className="text-[#c9a84c] text-xl md:text-2xl font-bold">✨ {finalQ.answer}</p>
            </div>
          )}
        </div>

        <button
          onClick={onFinish}
          className="w-full bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-black text-xl py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-lg shadow-[#c9a84c]/20 hover:scale-[1.01]"
        >
          🏆 Подвести итоги
        </button>
      </div>
    </div>
  );
}

export function GameOver({ room, onRestart }: { room: RoomStateLike; onRestart: () => void }) {
  const sorted = [...toUiTeams(room as any)].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  return (
    <>
      <Confetti />
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-gradient-to-b from-[#1a3a2a] to-[#0d2818] backdrop-blur-md rounded-3xl p-8 md:p-12 max-w-2xl w-full border-2 border-[#c9a84c]/40 shadow-2xl text-center animate-slide-up">
          <div className="mb-8">
            <div className="relative inline-block">
              <Trophy className="w-24 h-24 text-[#c9a84c] mx-auto mb-4 animate-float" />
              <Crown className="w-10 h-10 text-yellow-400 absolute -top-4 left-1/2 -translate-x-1/2 animate-bounce" />
            </div>
            <h1 className="text-5xl md:text-7xl font-black text-[#c9a84c] mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>
              Игра окончена!
            </h1>
            <p className="text-[#e8dcc8]/70 text-lg">🎉 Победитель и финальные очки</p>
          </div>

          <div className="bg-gradient-to-r from-[#c9a84c]/15 to-[#daa520]/15 border-2 border-[#c9a84c]/50 rounded-2xl p-6 mb-8 animate-glow">
            <p className="text-[#e8dcc8]/50 text-sm uppercase tracking-widest mb-2">🏆 Победитель</p>
            <div className="flex items-center justify-center gap-3 mb-2">
              <span className="text-4xl">{room.teams.find((t) => t.id === [ ...room.teams ].sort((a,b)=>b.score-a.score)[0]?.id)?.emoji}</span>
              <span className="text-[#c9a84c] text-3xl md:text-4xl font-black" style={{ fontFamily: "'Playfair Display', serif" }}>
                {winner?.name}
              </span>
            </div>
            <p className="text-[#c9a84c] text-6xl font-black tabular-nums">{winner?.score}</p>
            <p className="text-[#e8dcc8]/40 text-sm mt-1">очков</p>
          </div>

          <div className="space-y-2 mb-8">
            {sorted.map((team, idx) => {
              const rt = room.teams.find((t) => t.slot === team.id);
              return (
                <div
                  key={team.id}
                  className={`flex items-center gap-3 rounded-xl p-4 ${idx === 0 ? 'bg-[#c9a84c]/10 border border-[#c9a84c]/30' : 'bg-[#0d2818]/40 border border-white/5'}`}
                >
                  <span className="text-2xl w-10">{['🥇', '🥈', '🥉'][idx]}</span>
                  <span className="text-xl">{rt?.emoji}</span>
                  <span className="text-[#e8dcc8] font-semibold flex-1 text-left text-lg">{team.name}</span>
                  <span className="text-[#c9a84c] font-bold text-xl tabular-nums">{team.score}</span>
                </div>
              );
            })}
          </div>

          <button
            onClick={onRestart}
            className="bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-black text-xl px-10 py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-lg shadow-[#c9a84c]/20 hover:scale-105 active:scale-95"
          >
            🔄 Играть снова
          </button>
        </div>
      </div>
    </>
  );
}

type RoomStateLike = {
  teams: { id: string; slot: number; name: string; emoji: string; score: number; color: string }[];
};

