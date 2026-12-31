import { useState } from 'react';
import { uploadMedia } from '../lib/connection';
import type { MediaItem } from '../types';

interface Props {
  code: string;
  hostToken: string;
  items: MediaItem[];
  currentKey: string | null;
  onAction: (message: object) => void;
}

const KINDS = [
  { kind: 'image', label: '🖼 Фото', accept: 'image/jpeg,image/png,image/webp,image/gif' },
  { kind: 'audio', label: '🎵 Аудио', accept: 'audio/*' },
] as const;

/** Только для ведущего: прикрепить фото или аудио к любому вопросу. */
export default function MediaManager({ code, hostToken, items, currentKey, onAction }: Props) {
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const item = items.find((i) => i.key === picked)
    || items.find((i) => i.key === currentKey)
    || items[0];
  if (!item) return null;

  const upload = async (kind: 'image' | 'audio', file: File) => {
    const key = item.key;
    setBusy(true);
    setMessage('Загружаем…');
    try {
      const url = await uploadMedia(code, hostToken, file);
      onAction({ t: 'host:set-media', key, kind, url });
      setMessage('✓ Файл прикреплён');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось загрузить файл');
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mt-5 border-t border-[var(--gold)]/15 pt-4">
      <summary className="list-none text-sm font-bold text-[var(--gold)]/85 hover:text-[var(--gold-soft)]">
        🖼🎵 Фото и аудио к вопросам ({items.filter((i) => i.image || i.audio).length}) ▾
      </summary>
      <select
        value={item.key}
        onChange={(event) => { setPicked(event.target.value); setMessage(''); }}
        className="mt-3 w-full rounded-lg border border-[var(--gold)]/30 bg-[var(--surface)] px-3 py-2 text-sm text-[var(--cream)]"
      >
        {items.map((i) => (
          <option key={i.key} value={i.key}>{i.image ? '🖼 ' : ''}{i.audio ? '🎵 ' : ''}{i.label}</option>
        ))}
      </select>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {KINDS.map(({ kind, label, accept }) => (
          <div key={kind} className="rounded-xl border border-[var(--gold)]/15 bg-[var(--surface)]/60 p-3 text-sm text-[var(--cream)]/75">
            <div className="mb-2 font-bold">{label}</div>
            <input
              type="file"
              accept={accept}
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) upload(kind, file);
              }}
              className="w-full text-xs"
            />
            {item[kind] && (
              <div className="mt-2">
                {kind === 'image'
                  ? <img src={item[kind]!} alt="" className="max-h-28 rounded-lg" />
                  : <audio src={item[kind]!} controls className="w-full" />}
                <button
                  type="button"
                  onClick={() => onAction({ t: 'host:set-media', key: item.key, kind, url: null })}
                  className="mt-2 rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300"
                >Убрать</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--cream)]/45">{message || 'До 8 МБ. Файлы хранятся в этой комнате.'}</p>
    </details>
  );
}
