/**
 * Audit the preserved SIQ source cards after automatic modifiers were removed.
 * Run: node scripts/audit-modifiers.mjs
 */
import { writeFileSync } from 'node:fs';
import deck from '../src/data/decks/zoomer.js';
import { MODIFIERS } from '../src/shared/modifiers.mjs';

const boardEntries = deck.rounds.flatMap((round, roundIndex) =>
  round.categories.flatMap((category) => category.questions.map((question) => ({
    round: roundIndex + 1,
    category: category.name,
    archive: category.archive,
    source: category.source,
    ...question,
  }))));
const finalEntries = deck.final.themes.map((theme, index) => ({
  round: 'final',
  category: theme.theme,
  archive: null,
  source: theme.source,
  id: `final-${index}`,
  ...theme,
}));
const allEntries = [...boardEntries, ...finalEntries];
const sourceModifiers = boardEntries.filter((entry) => entry.sourceKind === 'modifier');
const modifierWords = /модификатор|иммунитет|подарок|подарки|аукцион|плюс\s*на\s*минус|попроси\s*очки|поменяй|обменяй|забери|отними|добавь|плюс|минус|баллов|очков|халяв|соперник|лидер/i;
const textOf = (entry) => `${entry.question || ''}\n${entry.answer || ''}`;
const keywordMatches = allEntries.filter((entry) => modifierWords.test(textOf(entry)));
const unmarkedMatches = keywordMatches.filter((entry) => entry.sourceKind !== 'modifier');
const unmarkedSourceCards = sourceModifiers.filter((entry) => !modifierWords.test(textOf(entry)));
if (unmarkedMatches.length || unmarkedSourceCards.length) {
  throw new Error(`Modifier audit mismatch: unmarked=${unmarkedMatches.map((entry) => entry.id)}, unmarkedSource=${unmarkedSourceCards.map((entry) => entry.id)}`);
}
if (MODIFIERS.length !== 0 || sourceModifiers.length !== 9 || allEntries.length !== 258) {
  throw new Error(`Unexpected counts: app=${MODIFIERS.length}, source=${sourceModifiers.length}, all=${allEntries.length}`);
}

const clean = (value) => String(value ?? '—').replaceAll('\n', ' ').replaceAll('|', '\\|');
const lines = [
  '# Отчёт по модификаторам «Своей игры»',
  '',
  'Проверены активная колода `src/data/decks/zoomer.js`, каталог `src/shared/modifiers.mjs` и все тексты вопросов/ответов, включая финал.',
  '',
  '## Текущее состояние',
  '',
  '- Автоматические модификаторы **отключены**: каталог правил пуст, назначаемых вопросов нет, эффекты не применяются.',
  `- В банке сохранено **${allEntries.length}** исходных записей: ${boardEntries.length} для табло и ${finalEntries.length} финалов.`,
  `- Отдельных исходных SIQ-карточек с пометкой модификатора: **${sourceModifiers.length}**. Они сохранены как обычные вопросы.`,
  `- Широкий поиск по типичным словам модификаторов нашёл **${keywordMatches.length}** карточек; все они уже имеют \`sourceKind: "modifier"\`. Не помеченных совпадений: **${unmarkedMatches.length}**.`,
  '- В 17 финальных темах совпадений по этому поиску нет.',
  '- Старые сохранённые комнаты очищаются от назначений, замещающих карточек, событий и иммунитета при нормализации.',
  '',
  '## Как помечаются исходные карточки',
  '',
  'На табло, общем экране, в открытом вопросе и на телефоне используется **нейтральная пустая точка без цвета**. Автоматические модификаторы, цветные точки, названия правил и список модификаторов раунда не отображаются.',
  '',
  '## Исходные SIQ-карточки с модификаторами',
  '',
  'Это исходные вопросы, а не автоматические эффекты. Их текст и ответы сохраняются без выдуманных замен; приложение не исполняет их инструкции автоматически.',
  '',
  '| Раунд | Тема | ID | Номинал | Вопрос из источника | Ответ из источника |',
  '|---|---|---|---:|---|---|',
  ...sourceModifiers.map((entry) => `| ${entry.round} | ${clean(entry.category)} | \`${entry.id}\` | ${entry.value} | ${clean(entry.question)} | ${clean(entry.answer)} |`),
  '',
];
writeFileSync(new URL('../MODIFIERS_REPORT.md', import.meta.url), lines.join('\n'), 'utf8');
console.log(`MODIFIERS_REPORT.md: ${MODIFIERS.length} automatic modifiers, ${sourceModifiers.length} preserved source cards, ${allEntries.length} source records checked`);
