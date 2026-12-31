/**
 * Выбор источника тем для табло.
 *
 * Три присланных .siq-архива уже лежат в колоде (`zoomer.js`). Раньше табло
 * всегда собиралось случайным миксом 50/25/25; теперь ведущий может в углу
 * переключить архив и получить темы именно из него.
 */
export const ARCHIVES = Object.freeze([
  { id: 'mix', label: 'Микс', hint: 'Темы из всех трёх архивов (50/25/25)' },
  { id: 1, label: 'Дора Копейкин', hint: '27 Коваль - Дора Копейкин.siq' },
  { id: 2, label: 'СВОЯК №3', hint: 'Гудков, ФрамеТамер, Сатир' },
  { id: 3, label: 'СВОЯК №5', hint: 'Куруч, Динара, Сатир' },
]);

export const ARCHIVE_COUNT = ARCHIVES.length - 1;

/** Привести значение из комнаты/сообщения к допустимому id архива. */
export function normalizeArchiveMode(value) {
  if (value === 'mix' || value === 'all' || value === null || value === undefined) return 'mix';
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= ARCHIVE_COUNT ? numeric : 'mix';
}

export function archiveLabel(mode) {
  return ARCHIVES.find((item) => item.id === mode)?.label || ARCHIVES[0].label;
}
