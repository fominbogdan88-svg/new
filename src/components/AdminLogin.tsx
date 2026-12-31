import { useState } from 'react';
import type { ConnStatus } from '../lib/connection';
import Scenery from './Scenery';
import UpdateButton from './UpdateButton';

interface Props {
  roomCode: string;
  screen?: boolean;
  status: ConnStatus;
  error: string | null;
  onLogin: (code: string, password: string) => void;
}

export default function AdminLogin({ roomCode, screen = false, status, error, onLogin }: Props) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState(roomCode);
  const normalized = password.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <div className="relative min-h-screen">
      <Scenery />
      <div className="screen relative z-10">
      <div className="ny-card w-full max-w-md animate-slide-up p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="text-5xl mb-3">{screen ? '📺' : '🛡️'}</div>
          <h1 className="title-gold text-4xl">СВОЯ ИГРА</h1>
          <p className="text-[var(--cream)]/55 text-sm mt-2">{screen ? 'Общий экран' : 'Админ-пульт'} {roomCode && `· комната ${roomCode}`}</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form className="relative" onSubmit={(event) => { event.preventDefault(); if (code.length >= 4 && normalized.length >= 4) onLogin(code, normalized); }}>
          <label className="block text-xs uppercase tracking-widest text-[var(--cream)]/50 mb-2">
            Код комнаты
          </label>
          <input
            value={code}
            autoFocus={!roomCode}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder="НАПРИМЕР K7M4P"
            className="mb-4 w-full rounded-xl border-2 border-[var(--gold)]/30 bg-[var(--surface)] px-4 py-3 text-center text-xl font-black uppercase tracking-[0.3em] text-[var(--gold)] focus:outline-none focus:border-[var(--gold)]"
          />
          <label className="block text-xs uppercase tracking-widest text-[var(--cream)]/50 mb-2">
            {screen ? 'Пароль команд' : 'Пароль админа'}
          </label>
          <input
            type="password"
            autoFocus={Boolean(roomCode)}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={screen ? 'Пароль для команд' : 'Введите пароль ведущего'}
            minLength={4}
            maxLength={12}
            className="w-full rounded-xl border-2 border-[var(--gold)]/30 bg-[var(--surface)] px-4 py-3 text-center text-xl font-bold tracking-widest text-[var(--gold)] focus:outline-none focus:border-[var(--gold)]"
          />
          <p className="mt-2 text-xs text-[var(--cream)]/35">
            {screen ? 'Пароль команд показан в админ-пульте ведущего.' : 'Пароль админа показан в админ-пульте после создания комнаты.'}
          </p>
          <button
            type="submit"
            disabled={code.length < 4 || normalized.length < 4}
            className="btn-gold mt-5 w-full rounded-xl py-3.5 text-lg font-black"
          >
            {status === 'connecting' ? 'Проверяем...' : screen ? 'Открыть общий экран' : 'Открыть админ-пульт'}
          </button>
          <a href={window.location.pathname} className="mt-4 block text-center text-sm text-[var(--cream)]/55 hover:text-[var(--gold-soft)]">← На главную</a>
          <div className="mt-4 flex justify-center">
            <UpdateButton compact />
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}
