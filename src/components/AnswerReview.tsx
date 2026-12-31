import { Check, Minus, X } from 'lucide-react';
import type { RoomTeam } from '../types';

type Verdict = 'correct' | 'wrong' | 'zero' | null;

interface Props {
  teams: RoomTeam[];
  questionValue: number;
  onVerdict: (teamId: string, verdict: Verdict) => void;
}

/** Host verdicts for one ordinary question. */
export default function AnswerReview({ teams, questionValue, onVerdict }: Props) {
  return (
    <div className="border-t border-[var(--gold)]/15 pt-4">
      <div className="text-center mb-1">
        <p className="text-[var(--cream)]/60 text-sm font-bold uppercase tracking-wider">
          Проверка ответов команд
        </p>
        <p className="text-[var(--cream)]/40 text-xs mt-1">
          Виден текст ответа. Выберите вердикт: прибавить, снять или оставить 0.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        {teams.map((team) => {
          const status = team.verdict;
          // При «плюс на минус» верный ответ снимает очки, а неверный — добавляет,
          // поэтому кнопки показывают реальные знаки, а не «+−400».
          const correctValue = questionValue;
          const wrongValue = -questionValue;
          const sign = (value: number) => `${value > 0 ? '+' : '−'}${Math.abs(value)}`;
          const correctLabel = sign(correctValue);
          const wrongLabel = sign(wrongValue);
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
                      : 'bg-[var(--surface)]/60 border-white/5'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-[var(--gold)]/50 text-xs w-4">{team.slot + 1}.</span>
                <span className="text-[var(--cream)] font-medium flex-1 truncate text-sm">
                  {team.emoji} {team.name}
                </span>
                <span className="text-[var(--gold)] text-xs font-bold whitespace-nowrap">
                  {team.score} очк.
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-2">
                <span className={`inline-flex px-2 py-1 rounded-lg text-[11px] font-bold ${
                  status === 'correct'
                    ? 'bg-green-500/15 text-green-300'
                    : status === 'wrong'
                      ? 'bg-red-500/15 text-red-300'
                      : status === 'zero'
                        ? 'bg-gray-500/15 text-gray-300'
                        : 'bg-white/5 text-[var(--cream)]/40'
                }`}>
                  {statusLabel}
                </span>
              </div>

              <div className="mt-2 rounded-lg bg-[var(--surface)]/80 border border-white/5 px-2.5 py-2 text-xs sm:text-sm break-words">
                <span className="text-[var(--gold)]/60 mr-1">Ответ:</span>
                {team.answer
                  ? <span className="text-[var(--cream)]/85">«{team.answer}»</span>
                  : <span className="text-[var(--cream)]/30">команда не отправила текст</span>}
              </div>

              <div className="grid grid-cols-3 gap-1.5 mt-2">
                <button
                  onClick={() => onVerdict(team.id, status === 'correct' ? null : 'correct')}
                  title={`Верно: ${correctLabel}`}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition ${
                    status === 'correct'
                      ? 'bg-green-600/50 border-green-400 text-white'
                      : 'bg-green-500/10 border-green-500/25 text-green-300 hover:bg-green-500/20'
                  }`}
                ><Check className="w-3.5 h-3.5" />{correctLabel}</button>
                <button
                  onClick={() => onVerdict(team.id, status === 'wrong' ? null : 'wrong')}
                  title={`Неверно: ${wrongLabel}`}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition ${
                    status === 'wrong'
                      ? 'bg-red-600/50 border-red-400 text-white'
                      : 'bg-red-500/10 border-red-500/25 text-red-300 hover:bg-red-500/20'
                  }`}
                ><Minus className="w-3.5 h-3.5" />{wrongLabel}</button>
                <button
                  onClick={() => onVerdict(team.id, status === 'zero' ? null : 'zero')}
                  title="Оставить 0 очков за этот ответ"
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-sm font-bold transition ${
                    status === 'zero'
                      ? 'bg-gray-500/50 border-gray-300 text-white'
                      : 'bg-white/5 border-white/10 text-[var(--cream)]/70 hover:bg-white/10'
                  }`}
                ><X className="w-3.5 h-3.5" />0</button>
              </div>

              {status && (
                <button
                  onClick={() => onVerdict(team.id, null)}
                  className="mt-2 text-[11px] text-[var(--cream)]/35 hover:text-[var(--cream)]/70 transition"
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
