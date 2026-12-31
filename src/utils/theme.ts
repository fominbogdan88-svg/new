import { DEFAULT_THEME, normalizeTheme } from '../shared/themes.mjs';

const STORAGE_KEY = 'svoyak_theme_v2';

/** Тема хранится только в браузере: она не влияет на комнату, очки и вопросы. */
export function loadTheme(): string {
  try {
    return normalizeTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: string): string {
  const value = normalizeTheme(theme);
  document.documentElement.setAttribute('data-theme', value);
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch { /* приватный режим — просто не запоминаем */ }
  return value;
}
