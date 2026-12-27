/**
 * Модификаторы и отдельные события «Своя игра».
 * Каталог общий для Node-сервера, Cloudflare Worker и React-клиента.
 *
 * `event: true` означает отдельное событие с табло. Остальные модификаторы
 * объявляются на открытом вопросе и применяются первой команде, нажавшей кнопку.
 * «Подарок» и «Подарки» остаются отдельными событиями.
 */
export const MODIFIER_ROUNDS = [
  {
    index: 0,
    title: 'Раунд 1 · лёгкие',
    description: 'Иммунитет и «Попроси очки» применяются первому нажавшему; «Подарок» — отдельное событие.',
  },
  {
    index: 1,
    title: 'Раунд 2 · жёсткие',
    description: 'Аукцион и смена знака счёта применяются первому нажавшему.',
  },
  {
    index: 2,
    title: 'Раунд 3 · баланс',
    description: 'Только видимая метка «Подарки» без влияния на счёт и вопросы.',
  },
];

export const MODIFIERS = [
  {
    id: 'immunity',
    name: 'Иммунитет',
    emoji: '🛡️',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: false,
    roundLong: true,
    description: 'На вопросе появляется надпись модификатора. Первая команда, нажавшая кнопку, получает иммунитет до конца раунда: неверные ответы не отнимают очки.',
  },
  {
    id: 'gift',
    name: 'Подарок',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'none',
    event: true,
    instant: false,
    description: 'Отдельное событие: первая команда, нажавшая кнопку, автоматически получает номинал вопроса.',
  },
  {
    id: 'ask_points',
    name: 'Попроси очки',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: false,
    needsAmount: true,
    description: 'На вопросе появляется надпись модификатора. Ведущий указывает ненулевую сумму, а первая команда, нажавшая кнопку, сразу получает или теряет её.',
  },
  {
    id: 'auction',
    name: 'Аукцион',
    emoji: '🔨',
    level: 'жёсткий',
    rounds: [1],
    target: 'first_buzz',
    event: false,
    instant: false,
    description: 'На вопросе появляется надпись модификатора. Первая команда сама назначает ставку, а затем отвечает. Ставка заменяет номинал вопроса при верном и неверном ответе.',
  },
  {
    id: 'plus_minus',
    name: 'Плюс на минус',
    emoji: '➕➖',
    level: 'жёсткий',
    rounds: [1],
    target: 'first_buzz',
    event: false,
    instant: false,
    description: 'На вопросе появляется надпись модификатора. Первая команда, нажавшая кнопку, сразу меняет знак своего счёта.',
  },
  {
    id: 'gifts',
    name: 'Подарки',
    emoji: '🎁',
    level: 'баланс',
    rounds: [2],
    target: 'none',
    event: true,
    instant: false,
    labelOnly: true,
    description: 'Видимая метка «Подарки». Счёт и вопросы не изменяются; ведущий закрывает метку вручную.',
  },
];

export const MODIFIER_MAP = Object.fromEntries(MODIFIERS.map((modifier) => [modifier.id, modifier]));

export const modifiersForRound = (roundIndex) =>
  MODIFIERS.filter((modifier) => modifier.rounds.includes(roundIndex));

export const eventsForRound = (roundIndex) =>
  modifiersForRound(roundIndex).filter((modifier) => modifier.event);

export const modifierById = (id) => MODIFIER_MAP[id] || null;

export const isEventModifier = (id) => Boolean(MODIFIER_MAP[id]?.event);
