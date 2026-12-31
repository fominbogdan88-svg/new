import { useEffect, useState } from 'react';
import type { RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  /** Текущая разсадка: id команд слева направо. */
  seats: string[];
  /** Пока идёт вопрос или финал, разсадку менять поздно. */
  editable: boolean;
  onAction: (message: object) => void;
}

/**
 * Разсадка команд за столом: ведущий в начале игры указывает, кто где сидит.
 * От этого зависит, кто «сосед справа» в подкупе и кто «дальше всех от ведущего».
 */
export default function SeatOrderPanel({ teams, seats, editable, onAction }: Props) {
  const ordered = [...teams].sort((a, b) => a.slot - b.slot);
  const current = seats.length === teams.length ? seats : ordered.map((team) => team.id);
  const [draft, setDraft] = useState<string[]>(current);
  // Разсадка на сервере изменилась (сохранили или пришла из комнаты) — берём её.
  const serverSeats = current.join(',');
  useEffect(() => { setDraft(current); }, [serverSeats]);
  const order = draft.length === teams.length ? draft : current;
  const same = order.length === current.length && order.every((id, index) => id === current[index]);

  const move = (index: number, delta: number) => {
    if (!editable) return;
    const next = [...order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraft(next);
  };

  const apply = () => {
    if (!editable) return;
    onAction({ t: 'host:set-seats', seats: order });
  };

  const dirty = !same;
  const label = (id: string) => {
    const team = teams.find((item) => item.id === id);
    return team ? `${team.emoji} ${team.name}` : id;
  };

  return (
    <section
      data-seat-order
      className="rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/45 p-4"
    >
      <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--cream)]/60">
        Разсадка команд
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--cream)]/45">
        Кто где сидит за столом: слева направо. Нужна для «соседа справа» в подкупе и для «дальше всех от ведущего».
      </p>

      <ol className="mt-3 space-y-2">
        {order.map((id, index) => (
          <li key={id} className="flex items-center gap-2 rounded-xl bg-[var(--surface)]/70 px-3 py-2">
            <span className="w-4 text-xs font-black text-[var(--gold)]/60">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--cream)]">{label(id)}</span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--cream)]/35">
              {index === 0 ? 'слева' : index === order.length - 1 ? 'дальше всех' : 'середина'}
            </span>
            <button
              type="button"
              disabled={!editable || index === 0}
              onClick={() => move(index, -1)}
              aria-label={`Переставить «${label(id)}» левее`}
              className="rounded-lg bg-white/10 px-2 py-1 text-xs font-black text-[var(--cream)]/70 hover:bg-white/15 disabled:opacity-25"
            >←</button>
            <button
              type="button"
              disabled={!editable || index === order.length - 1}
              onClick={() => move(index, 1)}
              aria-label={`Переставить «${label(id)}» правее`}
              className="rounded-lg bg-white/10 px-2 py-1 text-xs font-black text-[var(--cream)]/70 hover:bg-white/15 disabled:opacity-25"
            >→</button>
          </li>
        ))}
      </ol>

      {!editable && (
        <p className="mt-3 text-xs text-[var(--cream)]/40">
          Разсадку можно менять в подготовке и между вопросами — пока не открыт вопрос.
        </p>
      )}

      {editable && (
        <button
          type="button"
          onClick={apply}
          disabled={!dirty}
          className="mt-3 w-full rounded-lg border border-[var(--gold)]/35 bg-[var(--gold)]/15 px-4 py-2 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)]/25 disabled:opacity-30"
        >
          {dirty ? 'Сохранить разсадку' : 'Разсадка сохранена'}
        </button>
      )}
    </section>
  );
}
