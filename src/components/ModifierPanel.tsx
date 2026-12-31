import type { ModifierState, RoomTeam } from '../types';

interface Props {
  modifier: ModifierState;
  teams: RoomTeam[];
  /** Разсадка команд слева направо — от неё зависит «сосед справа». */
  seats: string[];
  /** Кто первым нажал кнопку — он же «открывший ячейку» по умолчанию. */
  firstBuzzerId: string | null;
  onApply: (payload: Record<string, unknown>) => void;
}

const TEAM_BUTTON = 'rounded-lg border px-3 py-2 text-sm font-bold transition';

/**
 * Пульт ведущего для механики модификатора.
 *
 * Большинство механик решает сама команда на телефоне или они срабатывают
 * автоматически, поэтому у ведущего кнопки только там, где выбор за ним:
 *  - «Дальний от ведущего» — сам выбирает команду;
 *  - «Охладить лидера» — выбирает, кого охладить, если лидеров несколько.
 */
export default function ModifierPanel({ modifier, teams, seats, firstBuzzerId, onApply }: Props) {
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

      {!done && modifier.kind === 'swap' && (
        <p className="mt-3 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-3 py-2 text-xs text-[var(--cream)]/70">
          Как только команда нажмёт «ЖМУ КНОПКУ!», баллы по кругу переезжают вправо — само, без кнопок.
        </p>
      )}

      {!done && modifier.kind === 'sign-flip' && (
        <p className="mt-3 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-3 py-2 text-xs text-[var(--cream)]/70">
          Работает автоматически: верный ответ снимает очки, неверный — добавляет.
        </p>
      )}

      {!done && (modifier.kind === 'bribe' || modifier.kind === 'gift' || modifier.kind === 'steal') && (
        <p className="mt-3 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-3 py-2 text-xs text-[var(--cream)]/70">
          Решает команда, открывшая ячейку, — на своём телефоне.
          {modifier.kind === 'bribe' && ` Сосед справа — ${neighborLabel(teams, seats, first)}.`}
        </p>
      )}

      {!done && modifier.kind === 'far-penalty' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => apply({})} className={`${TEAM_BUTTON} border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25`}>
            −1000 тому, кто дальше всех от ведущего
          </button>
          {choices.map((team) => (
            <button key={`${team.id}-far`} type="button" onClick={() => apply({ teamId: team.id })} className={`${TEAM_BUTTON} border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]`}>
              {team.emoji} {team.name} — −1000
            </button>
          ))}
        </div>
      )}

      {!done && modifier.kind === 'leader-penalty' && modifier.awaitingHost && (
        <div className="mt-3 flex flex-wrap gap-2">
          {choices.map((team) => (
            <button key={`${team.id}-lead`} type="button" onClick={() => apply({ teamId: team.id })} className={`${TEAM_BUTTON} border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25`}>
              {team.emoji} {team.name} — −1000
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Подсказка «кто справа» для подкупа — по разсадке за столом. */
function neighborLabel(teams: RoomTeam[], seats: string[], first: RoomTeam | null): string {
  if (!first) return 'его увидит команда на телефоне';
  const order = seats.length ? seats : [...teams].sort((a, b) => a.slot - b.slot).map((team) => team.id);
  const index = order.indexOf(first.id);
  if (index === -1) return 'не определён';
  const rightId = order[(index + 1) % order.length];
  const right = teams.find((team) => team.id === rightId);
  if (!right || right.id === first.id) return 'не определён';
  return `${right.emoji} ${right.name}`;
}
