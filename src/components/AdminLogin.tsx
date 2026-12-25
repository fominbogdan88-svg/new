import { useState } from 'react';
import type { ConnStatus } from '../lib/connection';
import Scenery from './Scenery';

interface Props {
  roomCode: string;
  status: ConnStatus;
  error: string | null;
  onLogin: (password: string) => void;
}

export default function AdminLogin({ roomCode, status, error, onLogin }: Props) {
  const [password, setPassword] = useState('');
  const normalized = password.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <div className="relative min-h-screen">
      <Scenery />
      <div className="screen relative z-10">
      <div className="ny-card w-full max-w-md animate-slide-up p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="text-5xl mb-3">🛡️</div>
          <h1 className="title-gold text-4xl">СВОЯ ИГРА</h1>
          <p className="text-[#e8dcc8]/55 text-sm mt-2">Админ-пульт · комната {roomCode}</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form className="relative" onSubmit={(event) => { event.preventDefault(); if (normalized.length >= 4) onLogin(normalized); }}>
          <label className="block text-xs uppercase tracking-widest text-[#e8dcc8]/50 mb-2">
            Пароль админа
          </label>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Введите пароль ведущего"
            minLength={4}
            maxLength={12}
            className="w-full rounded-xl border-2 border-[#c9a84c]/30 bg-[#0d2818] px-4 py-3 text-center text-xl font-bold tracking-widest text-[#c9a84c] focus:outline-none focus:border-[#c9a84c]"
          />
          <p className="mt-2 text-xs text-[#e8dcc8]/35">
            Пароль не записан в ссылке. Его показывает ведущий в настройках доступа.
          </p>
          <button
            type="submit"
            disabled={normalized.length < 4 || status === 'connecting'}
            className="btn-gold mt-5 w-full rounded-xl py-3.5 text-lg font-black"
          >
            {status === 'connecting' ? 'Проверяем...' : 'Открыть админ-пульт'}
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
