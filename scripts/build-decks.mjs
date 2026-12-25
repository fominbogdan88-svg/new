/**
 * Builds JSON question decks from the two original sources:
 *   1. data/classic-questions.ts — the user's React/Vite New Year app (original source)
 *   2. data/drive-deck.txt       — exported Google Slides «76 вопросов с ответами»
 *
 * Outputs ES modules (.js) so Node 22, Vite and both Wrangler 3 and 4 can import them.
 *
 * Run: node scripts/build-decks.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const decksDir = path.join(root, 'src/data/decks');
fs.mkdirSync(decksDir, { recursive: true });

const writeDeck = (deck) => {
  const file = path.join(decksDir, `${deck.id}.js`);
  fs.writeFileSync(file, '// Generated from source data — do not edit by hand.\nexport default ' + JSON.stringify(deck, null, 2) + ';\n', 'utf8');
  const count = deck.rounds.reduce(
    (n, r) => n + r.categories.reduce((m, c) => m + c.questions.length, 0),
    0
  );
  console.log(`${deck.id}: ${deck.rounds.length} rounds, ${count} board questions, ${deck.final.themes.length} final themes`);
};

// 1. Classic deck from the original app
const classic = await import(path.join(root, 'data/classic-questions.ts'));
const classicDeck = {
  id: 'classic',
  title: 'Новогодняя классика',
  subtitle: 'Оригинальная игра из вашего архива: 2 раунда + выбор темы финала',
  badge: 'АРХИВ',
  rounds: [classic.round1Data, classic.round2Data].map((r, ri) => ({
    name: `Раунд ${ri + 1}`,
    multiplier: r.multiplier,
    categories: r.categories.map((c, ci) => ({
      name: c.name,
      questions: c.questions.map((q, qi) => ({
        id: `c${ri + 1}c${ci + 1}q${qi + 1}`,
        value: q.value,
        question: q.question,
        answer: q.answer,
      })),
    })),
  })),
  final: { themes: classic.finalThemes.map((f) => ({ ...f })) },
};
writeDeck(classicDeck);

// 2. Drive Slides deck (76 questions with answers)
const raw = fs.readFileSync(path.join(root, 'data/drive-deck.txt'), 'utf8');
const lines = raw.split('\n').map((l) => l.trim());

const rounds = [];
let currentRound = null;
let expectedCategories = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const roundMatch = line.match(/^РАУНД\s+(\d+)$/);
  if (roundMatch) {
    const num = Number(roundMatch[1]);
    // Only the "Раунд N · табло" slide lists the 5 category headers
    const prev = lines.slice(0, i).reverse().find((l) => l !== '') || '';
    if (num <= 3 && prev === `Раунд ${num} · табло`) {
      const cats = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j] === '' || /^\d{2,4}$/.test(lines[j])) break;
        cats.push(lines[j]);
      }
      expectedCategories = cats.slice(0, 5);
      currentRound = {
        name: `Раунд ${num}`,
        multiplier: 1,
        categories: expectedCategories.map((name) => ({ name, questions: [] })),
      };
      rounds.push(currentRound);
    }
    continue;
  }

  const qMatch = line.match(/^(.+) · (\d{2,4})$/);
  if (!qMatch || qMatch[1] === 'Ответ' || !currentRound) continue;
  const [, label, valueStr] = qMatch;
  const value = Number(valueStr);
  const questionLines = [];
  let j = i + 1;
  while (j < lines.length && lines[j] !== '◀ ТАБЛО' && !lines[j].startsWith('Ответ ·')) {
    if (lines[j] !== '') questionLines.push(lines[j]);
    j++;
  }
  // find answer block
  let answerLines = [];
  const ansIdx = lines.findIndex((l, k) => k >= j && l === `Ответ · ${value}`);
  if (ansIdx !== -1) {
    for (let k = ansIdx + 1; k < lines.length && lines[k] !== '◀ ТАБЛО'; k++) {
      if (lines[k] !== '') answerLines.push(lines[k]);
    }
  }
  const cat = currentRound.categories.find((c) => c.name === label);
  if (!cat) continue;
  cat.questions.push({
    id: `d${rounds.length}c${currentRound.categories.indexOf(cat) + 1}q${value}`,
    value,
    question: questionLines.join(' '),
    answer: answerLines.join(' '),
  });
}

const finalQIdx = lines.findIndex((l) => l === 'Финал · вопрос');
const finalAIdx = lines.findIndex((l) => l === 'Финал · ответ');
const finalSlice = (start, end) => {
  const out = [];
  for (let k = start + 1; k < end; k++) if (lines[k] && !lines[k].startsWith('◀')) out.push(lines[k]);
  return out.join(' ');
};
const driveFinal = {
  theme: 'Магия',
  question: finalSlice(finalQIdx, finalAIdx),
  answer: finalSlice(finalAIdx, finalAIdx + 4),
};

const driveDeck = {
  id: 'newyear76',
  title: 'Новогодний архив · 76',
  subtitle: 'Полная подборка из презентации на Google Диске: 3 раунда + финал',
  badge: '76 ВОПРОСОВ',
  rounds,
  final: { themes: [driveFinal] },
};

// sanity checks
for (const r of driveDeck.rounds) {
  if (r.categories.length !== 5) throw new Error(`Round ${r.name}: expected 5 categories, got ${r.categories.length}`);
  for (const c of r.categories) {
    if (c.questions.length !== 5) throw new Error(`${r.name} / ${c.name}: expected 5 questions, got ${c.questions.length}`);
    for (const q of c.questions) {
      if (!q.question || !q.answer) throw new Error(`Empty question/answer: ${q.id}`);
    }
  }
}
if (!driveFinal.question || !driveFinal.answer) throw new Error('Final question parse failed');
writeDeck(driveDeck);
