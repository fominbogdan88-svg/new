import { useState } from 'react';
import type { ModifierState, RoomQuestion, RoomTeam } from '../types';

interface Props {
  modifier: ModifierState;
  question: RoomQuestion;
  teams: RoomTeam[];
  /** Кто первым нажал кнопку — он же «открывший ячейку» по умолчанию. */
  firstBuzzerId: string | null;
  onApply: (payload: Record<string, unknown>) => void;
}

const TEAM_BUTTON = 'rounded-lg border px-3 py-2 text-sm font-bold transition';

/**
 * Пульт ведущего для отдельной механики модификатора. У каждого из восьми
 * модификаторов свой набор кнопок: где-то выбор команды, где-то «поделиться
 * или пожадничать», а «+1000 первому на кнопке» решается сам.
 */
export default function ModifierPanel({ modifier, question, teams, firstBuzzerId, onApply }: Props) {
  const done = modifier.resolved;
  const first = teams.find((team) => team.id === firstBuzzerId) || null;
  const activeTeams = teams.filter((team) => team.claimed || team.manuallyScored || team.score !== 0);
  const choices = activeTeams.length ? activeTeams : teams;
  const apply = (extra: Record<string, unknown>) =>
    onApply({ t: 'host:modifier', kind: modifier.kind, ...extra });

  return (
    <div data-modifier-panel className="rounded-xl border border-[var(--gold)]/35 bg-[var(--surface)]/60 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--gold)]/70">Механика модификатора</div>
          <div className="text-base font-black text-[var(--gold-soft)]">{modifier.title}</div>
        </div>
        {first && (
          <span className="rounded-full border border-[var(--gold)]/30 bg-[var(--gold)]/10 px-3 py-1 text-[11px] font-bold text-[var(--gold)]/80">
            Первый на кнопке: {first.emoji} {first.name}
          </span>
        )}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--cream)]/70">{modifier.rule}</p>

      {done && modifier.result && (
        <div className="mt-3 rounded-lg border border-green-500/35 bg-green-900/20 px-3 py-2 text-sm font-bold text-green-200">
          ✓ {modifier.result.text}
        </div>
      )}

      {!done && modifier.kind === 'buzz-bonus' && (
        <p className="mt-3 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-3 py-2 text-xs text-[var(--cream)]/70">
          Бонус +1000 начисляется автоматически первой команде, нажавшей кнопку. Ждём первого нажатия.
        </p>
      )}

      {!done && modifier.kind === 'sign-flip' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => apply({})} className={`${TEAM_BUTTON} border-[var(--gold)]/40 bg-[var(--gold)]/15 text-[var(--gold)] hover:bg-[var(--gold)]/25`}>
            Включить «плюс на минус» на этом вопросе
          </button>
        </div>
      )}

      {!done && modifier.kind === 'bribe' && (
        <div className="mt-3 space-y-2">
          <div className="text-xs text-[var(--cream)]/60">
            Кто открыл ячейку: {first ? `${first.emoji} ${first.name}` : `${question.category} · ${question.value}`}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => apply({ teamId: firstBuzzerId || undefined, choice: 'generous' })} className={`${TEAM_BUTTON} border-green-500/40 bg-green-500/15 text-green-200 hover:bg-green-500/25`}>
              Поделиться: +1000 обоим
            </button>
            <button type="button" onClick={() => apply({ teamId: firstBuzzerId || undefined, choice: 'greedy' })} className={`${TEAM_BUTTON} border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25`}>
              Пожадничать: −1000
            </button>
          </div>
          {!first && (
            <div className="flex flex-wrap gap-2">
              {choices.map((team) => (
                <button key={`${team.id}-gen`} type="button" onClick={() => apply({ teamId: team.id, choice: 'generous' })} className={`${TEAM_BUTTON} border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]`}>
                  {team.emoji} {team.name} — открыл(а)
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!done && (modifier.kind === 'swap' || modifier.kind === 'exchange') && (
        <div className="mt-3 space-y-2">
          <div className="text-xs text-[var(--cream)]/60">
            {modifier.kind === 'swap' ? 'Выберите двух соседей — они меняются баллами.' : 'Кто получил вопрос и у кого забирает очки.'}
          </div>
          <ModifierPairPicker teams={teams} onPick={(left, right) => apply({ teamId: left, targetId: right })} />
        </div>
      )}

      {!done && modifier.kind === 'steal' && (
        <div className="mt-3 space-y-2">
          <div className="text-xs text-[var(--cream)]/60">Кто забирает 1000 и у кого.</div>
          <ModifierPairPicker teams={teams} onPick={(left, right) => apply({ teamId: left, targetId: right })} />
        </div>
      )}

      {!done && modifier.kind === 'far-penalty' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => apply({})} className={`${TEAM_BUTTON} border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25`}>
            −1000 дальнему от ведущего
          </button>
          {choices.map((team) => (
            <button key={`${team.id}-far`} type="button" onClick={() => apply({ teamId: team.id })} className={`${TEAM_BUTTON} border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]`}>
              {team.emoji} {team.name} — −1000
            </button>
          ))}
        </div>
      )}

      {!done && modifier.kind === 'leader-penalty' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => apply({})} className={`${TEAM_BUTTON} border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25`}>
            −1000 лидеру
          </button>
          {choices.map((team) => (
            <button key={`${team.id}-lead`} type="button" onClick={() => apply({ teamId: team.id })} className={`${TEAM_BUTTON} border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]`}>
              {team.emoji} {team.name} — −1000
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Выбор пары команд: сначала первый, потом второй (повторный клик по тому же — сброс). */
function ModifierPairPicker({ teams, onPick }: { teams: RoomTeam[]; onPick: (left: string, right: string) => void }) {
  return <PairPickerInner teams={teams} onPick={onPick} />;
}

function PairPickerInner({ teams, onPick }: { teams: RoomTeam[]; onPick: (left: string, right: string) => void }) {
  const [left, setLeft] = useState<string | null>(null);
  const [right, setRight] = useState<string | null>(null);
  const pick = (id: string) => {
    if (left === id) { setLeft(null); return; }
    if (!left) { setLeft(id); return; }
    if (right === id) { setRight(null); return; }
    setRight(id);
    onPick(left, id);
    setLeft(null);
    setRight(null);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {teams.map((team) => {
        const selected = left === team.id || right === team.id;
        return (
          <button
            key={team.id}
            type="button"
            onClick={() => pick(team.id)}
            className={`${TEAM_BUTTON} ${
              selected
                ? 'border-[var(--gold)] bg-[var(--gold)]/25 text-[var(--gold-soft)]'
                : 'border-white/10 bg-white/5 text-[var(--cream)]/75 hover:bg-white/10'
            }`}
          >
            {team.emoji} {team.name}
            {left === team.id && <span className="ml-1 text-[10px] opacity-70">1-й</span>}
          </button>
        );
      })}
    </div>
  );
}
