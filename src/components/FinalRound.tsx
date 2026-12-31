import { Trophy, Star, Zap } from 'lucide-react';
import Confetti from './Confetti';
import type { RoomFinal, RoomTeam } from '../types';
import MediaBlock from './MediaBlock';
import ScoreBoard from './ScoreBoard';
import { toUiTeams } from '../types';
import { rankForScore } from '../utils/ranking';
import { fixedSlotOrder, fixedTeamOrder } from '../shared/team-order.mjs';
import { isTeamWithResult, resultSummary, standingsOrder, totalScore } from '../shared/results.mjs';

export function FinalThemeSelection({
  themes,
  themeIndices = [],
  teams = [],
  turnTeamId = null,
  onEliminate,
}: {
  themes: string[];
  themeIndices?: number[];
  teams?: RoomTeam[];
  turnTeamId?: string | null;
  onEliminate?: (index: number) => void;
}) {
  // Display order is always the fixed slot order, never score/rank order.
  const orderedTeams = fixedSlotOrder(teams);
  const turnTeam = orderedTeams.find((team) => team.id === turnTeamId) || null;
  return (
    <div className="screen">
      <div className="ny-card p-5 sm:p-8 md:p-10 w-full max-w-5xl animate-slide-up">
        <div className="text-center mb-6">
          <Star className="w-14 h-14 text-[var(--gold)] mx-auto mb-4 animate-float" />
          <h1 className="title-gold mb-2 text-3xl md:text-5xl">ФИНАЛ · ОТСЕВ ТЕМ</h1>
          <p className="text-[var(--cream)]/70 text-lg">
            Команды по очереди убирают темы. Останется одна — затем будут ставки.
          </p>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-center gap-3 text-sm">
          <span className="rounded-full border border-[var(--gold)]/25 bg-[var(--surface)]/60 px-4 py-2 text-[var(--gold)]">
            Осталось тем: <b>{themes.length}</b>
          </span>
          <span className="rounded-full border border-[var(--gold)]/25 bg-[var(--surface)]/60 px-4 py-2 text-[var(--cream)]">
            {turnTeam ? `Ход: ${turnTeam.emoji} ${turnTeam.name}` : 'Ожидаем команду'}
          </span>
        </div>

        {/* Поле тем: аккуратные плитки, как в исходном шоу. Числовых номеров нет. */}
        <div data-final-tiles className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {themes.map((theme, poolIndex) => {
            const index = themeIndices[poolIndex] ?? poolIndex;
            const enabled = Boolean(onEliminate);
            return (
              <button
                key={`${index}-${theme}`}
                type="button"
                disabled={!enabled}
                onClick={() => onEliminate?.(index)}
                className="theme-tile relative flex aspect-[4/3] items-center justify-center rounded-2xl px-3 py-4 text-center text-base leading-tight sm:text-lg md:text-xl disabled:cursor-default"
              >
                <span className="break-words font-bold">{theme}</span>
                {enabled && (
                  <span className="absolute inset-x-3 bottom-2 text-[10px] font-bold uppercase tracking-wider text-[var(--gold)]/80">
                    убрать
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-5 text-center text-xs text-[var(--cream)]/45">
          Убранные темы исчезают из пула. Ведущий может выполнить ход за команду, если телефон отключён.
        </p>
      </div>
    </div>
  );
}

export function FinalBetting({ teams, theme }: { teams: RoomTeam[]; theme?: string }) {
  return (
    <div className="screen">
      <div className="ny-card p-5 sm:p-8 md:p-12 w-full max-w-2xl animate-slide-up">
        <div className="text-center mb-8">
          <Zap className="w-14 h-14 text-[var(--gold)] mx-auto mb-4 animate-float" />
          <h1 className="title-gold mb-2 text-3xl md:text-5xl">
            Ставки
          </h1>
          <p className="text-[var(--cream)]/70 text-lg">Команды ставят очки со своих телефонов</p>
          {theme && <p className="text-[var(--gold)] text-lg mt-2">Тема: {theme}</p>}
          <p className="text-[var(--cream)]/40 text-sm mt-2">Ставка: от 0 до текущего счёта</p>
        </div>

        <div className="space-y-3 mb-8">
          {fixedSlotOrder(teams).map((team) => (
            <div
              key={team.id}
              className="flex items-center gap-3 bg-[var(--surface)]/60 rounded-xl p-4 border border-[var(--gold)]/15"
            >
              <span className="text-2xl">{team.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[var(--cream)] font-medium truncate">{team.name}</div>
                <div className="text-[var(--gold)]/50 text-sm">
                  Счёт: <span className="font-bold text-[var(--gold)]">{team.score}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[var(--cream)]/40 text-[10px] uppercase tracking-wider">ставка</div>
                {/* Сумма ставки видна только ведущему. */}
                <div className={`text-2xl font-black tabular-nums ${team.betPlaced ? 'text-[var(--gold)]' : 'text-[var(--cream)]/25'}`}>
                  {team.betPlaced ? '✓' : '…'}
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

/** Общий экран: только вопрос, открытый ведущим ответ и очки. */
export function FinalQuestionView({
  finalQ,
  teams,
  audioNonce,
}: {
  finalQ: RoomFinal;
  teams: RoomTeam[];
  audioNonce: number;
}) {
  return (
    <div className="screen">
      <div className="ny-card w-full max-w-3xl animate-slide-up p-5 md:p-10">
        <div className="text-center mb-6">
          <span className="inline-block px-4 py-1 rounded-full bg-[var(--gold)]/10 border border-[var(--gold)]/20 text-[var(--gold)]/80 text-sm uppercase tracking-wider mb-3">
            Финал · {finalQ.theme}
          </span>
          <h1 className="title-gold mb-2 text-3xl md:text-5xl">
            Финальный вопрос
          </h1>
        </div>

        <div className="bg-[var(--surface)]/60 rounded-2xl p-6 md:p-8 mb-6 border border-[var(--gold)]/15">
          <p className="text-[var(--cream)] text-xl md:text-2xl text-center leading-relaxed">{finalQ.question}</p>
          <MediaBlock image={finalQ.image} audio={finalQ.audio} images={finalQ.images} audios={finalQ.audios} autoPlay replayKey={audioNonce} />
        </div>

        {(finalQ.answer || finalQ.answerMissing) && (
          <div className="relative mb-6 bg-gradient-to-r from-[var(--gold)]/10 to-[var(--gold-deep)]/10 border border-[var(--gold)]/30 rounded-xl p-5 text-center animate-slide-up">
            <p className="text-[var(--gold)] text-xl md:text-2xl font-bold">
              {finalQ.answerMissing ? 'Ответ не указан в исходнике' : `✨ ${finalQ.answer}`}
            </p>
            <MediaBlock
              image={finalQ.answerImage}
              audio={finalQ.answerAudio}
              images={finalQ.answerImages}
              audios={finalQ.answerAudios}
            />
          </div>
        )}

        <div className="relative">
          <ScoreBoard teams={toUiTeams({ teams })} compact />
        </div>
      </div>
    </div>
  );
}

export function GameOver({ room, onRestart }: { room: { teams: RoomTeam[] }; onRestart?: () => void }) {
  const ordered = fixedTeamOrder(toUiTeams(room));
  const { ranked, topScore, winners } = resultSummary(ordered);
  // Итоговое табло идёт по местам: победитель сверху.
  const standings = standingsOrder(ordered);
  const hasWinners = winners.length > 0;
  const medal = (score: number) => ['🥇', '🥈', '🥉'][rankForScore(ranked, score) - 1];
  const subtitle = winners.length > 1
    ? 'Ничья — победа общая!'
    : hasWinners ? 'С наступающим!' : 'Победитель не определён';
  return (
    <>
      {hasWinners && <Confetti />}
      <div className="screen">
        <div className="ny-card w-full max-w-2xl animate-slide-up p-5 text-center sm:p-8 md:p-12">
          <div className="mb-8">
            <div className="relative inline-block">
              <Trophy className="w-24 h-24 text-[var(--gold)] mx-auto mb-4 animate-float" />
            </div>
            <h1 className="title-gold mb-2 text-4xl sm:text-5xl md:text-6xl">
              Игра окончена!
            </h1>
            <div className="divider text-base">{subtitle}</div>
          </div>

          <div className="relative mb-8 rounded-2xl border-2 border-[var(--gold-soft)]/60 bg-gradient-to-b from-[var(--gold)]/20 to-[var(--plate-from)]/20 p-6 animate-glow">
            <p className="mb-2 text-sm uppercase tracking-widest text-[var(--cream)]/60">
              🏆 {winners.length > 1 ? 'Победители по общему счёту' : hasWinners ? 'Победитель по общему счёту' : 'Итоги игры'}
            </p>
            {hasWinners ? winners.map((team) => (
              <div key={team.id} className="title-gold text-3xl md:text-4xl">
                <span className="mr-2 text-white">{team.emoji}</span>{team.name}
              </div>
            )) : (
              <p className="py-3 text-lg text-[var(--cream)]/60">Команды не подключались или не набрали очков</p>
            )}
            <p className="mt-2 text-6xl font-black tabular-nums text-[var(--gold-soft)]">{topScore ?? '—'}</p>
            {topScore !== null && <p className="text-sm text-[var(--cream)]/50">очков</p>}
          </div>

          <div className="relative space-y-2 mb-8">
            {standings.map((team) => {
              const isWinner = winners.some((winner) => winner.id === team.id);
              return (
                <div
                  key={team.id}
                  className={`flex items-center gap-3 rounded-xl p-4 ${isWinner ? 'bg-[var(--gold)]/10 border border-[var(--gold)]/30' : 'bg-[var(--surface)]/40 border border-white/5'}`}
                >
                  <span className="text-2xl w-10">{isTeamWithResult(team) ? medal(totalScore(team)) : '—'}</span>
                  <span className="text-xl">{team.emoji}</span>
                  <span className="text-[var(--cream)] font-semibold min-w-0 flex-1 truncate text-left text-lg">{team.name}</span>
                  <span className="text-[var(--gold)] font-bold text-xl tabular-nums">{totalScore(team)}</span>
                </div>
              );
            })}
          </div>

          {onRestart && (
          <button
            onClick={onRestart}
            className="btn-gold relative rounded-2xl px-10 py-4 text-xl font-black"
          >
            🔄 Играть снова
          </button>
          )}
        </div>
      </div>
    </>
  );
}
