/**
 * Варианты оформления сайта.
 *
 * В присланных архивах было две версии дизайна: зелёно-золотая «Лес»
 * (сияние, сугроб, лента на плашках тем, блик на кнопках) и ночная синяя
 * «Ночь» (фон night.jpg, золото #e8c36a, шрифт Manrope). Текущая тема
 * «Ёлка» — исходное зелёное оформление. Переключение чисто визуальное:
 * очки, отыгранные вопросы, табло и финал не меняются.
 */
export const THEMES = Object.freeze([
  { id: 'tree', label: 'Ёлка', hint: 'Зелёно-золотое оформление' },
  { id: 'forest', label: 'Лес', hint: 'Сияние, сугроб и лента на темах' },
  { id: 'night', label: 'Ночь', hint: 'Синий зимний вечер' },
]);

export const DEFAULT_THEME = 'night';

export function normalizeTheme(value) {
  return THEMES.some((theme) => theme.id === value) ? value : DEFAULT_THEME;
}
