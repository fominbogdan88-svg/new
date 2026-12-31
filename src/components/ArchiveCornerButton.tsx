import { useEffect, useState } from 'react';
import { Layers, X } from 'lucide-react';
import type { ArchiveMode, ArchiveOption } from '../types';

interface Props {
  /** Текущий источник тем комнаты. */
  mode: ArchiveMode;
  /** Список вариантов из движка (микс + три .siq-архива). */
  options: ArchiveOption[];
  /** Смена архива запрещена, пока в раунде уже сыграны вопросы или открыт вопрос. */
  locked?: boolean;
  lockedHint?: string;
  onSelect: (mode: ArchiveMode) => void;
  /** Если задано, панель выбора открывается извне (кнопкой в шапке админки). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Плавающая кнопка в углу экрана: меняет, из какого присланного .siq-архива
 * собирать темы раунда. Кнопка одна — вместо стрелок ↑ ↓ у каждой темы.
 * Видна только ведущему (передаётся из App/AdminPanel).
 */
export default function ArchiveCornerButton({ mode, options, locked = false, lockedHint, onSelect, open: controlledOpen, onOpenChange }: Props) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = (value: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof value === 'function' ? value(open) : value;
    if (onOpenChange) onOpenChange(next); else setLocalOpen(next);
  };
  const list = options.length ? options : [{ id: 'mix' as ArchiveMode, label: 'Микс', hint: 'Темы из всех архивов' }];
  const current = list.find((item) => item.id === mode) || list[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-2 sm:bottom-6 sm:right-6">
      {open && (
        <div
          role="dialog"
          aria-label="Выбор архива тем"
          className="ny-card w-[min(20rem,calc(100vw-2rem))] animate-slide-up p-3"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black uppercase tracking-wider text-[var(--gold-soft)]">Темы раунда</div>
              <div className="mt-0.5 text-[11px] text-[var(--cream)]/55">Откуда брать пять тем на табло</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Закрыть выбор архива"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/5 text-[var(--cream)]/60 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-1.5">
            {list.map((item) => {
              const active = item.id === current.id;
              return (
                <button
                  key={String(item.id)}
                  type="button"
                  disabled={locked && !active}
                  onClick={() => {
                    setOpen(false);
                    if (!active) onSelect(item.id);
                  }}
                  title={locked && !active ? lockedHint : item.hint}
                  aria-pressed={active}
                  data-archive-option={String(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${
                    active
                      ? 'border-[var(--gold-soft)]/70 bg-[var(--gold)]/25 font-bold text-[var(--gold-soft)]'
                      : 'border-[var(--gold)]/25 bg-[var(--surface)]/60 text-[var(--cream)] enabled:hover:border-[var(--gold)]/60 enabled:hover:bg-[var(--surface)]/90 disabled:opacity-40'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{item.label}</span>
                    <span className="block truncate text-[11px] font-normal text-[var(--cream)]/50">{item.hint}</span>
                  </span>
                  {active && <span className="shrink-0 text-[10px] font-black uppercase tracking-wider">выбрано</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        title={`Темы: ${current.label} — нажмите, чтобы сменить архив`}
        aria-label={`Темы: ${current.label}. Сменить архив тем`}
        aria-expanded={open}
        data-archive-corner={String(current.id)}
        className="btn-gold flex h-14 w-14 flex-col items-center justify-center rounded-full shadow-2xl sm:h-16 sm:w-16"
      >
        <Layers className="h-5 w-5 sm:h-6 sm:w-6" />
        <span className="mt-0.5 max-w-[3.6rem] truncate text-[8px] font-black uppercase leading-none tracking-tight sm:max-w-[4.2rem] sm:text-[9px]">
          {current.label}
        </span>
      </button>
    </div>
  );
}
