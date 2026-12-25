/**
 * Optional game modifiers inspired by «Своя игра».
 * The host chooses one modifier for the current question. Rules are intentionally
 * explicit so the same catalog can be used by the Node server, Workers and React.
 */
export const MODIFIER_ROUNDS = [
  {
    index: 0,
    title: 'Раунд 1 · лёгкие',
    description: 'Можно поправить счёт или смягчить ошибку.',
  },
  {
    index: 1,
    title: 'Раунд 2 · жёсткие',
    description: 'Обмены, инверсия и ограничения на ответы.',
  },
  {
    index: 2,
    title: 'Раунд 3 · баланс',
    description: 'Бонусы и защита без резкой инверсии счёта.',
  },
];

export const MODIFIERS = [
  {
    id: 'risk_free',
    name: 'Без риска',
    emoji: '🛡️',
    level: 'лёгкий',
    rounds: [0],
    target: 'none',
    instant: false,
    description: 'За неверный ответ очки не списываются. За верный ответ — обычная цена вопроса.',
  },
  {
    id: 'gift',
    name: 'Подарок',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'team',
    instant: true,
    description: 'Ведущий сразу начисляет выбранной команде номинал вопроса. Обычные вердикты тоже продолжаются.',
  },
  {
    id: 'ask_points',
    name: 'Попроси очки',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'team',
    instant: true,
    description: 'Ведущий сам начисляет выбранной команде любую сумму: положительную или отрицательную.',
  },
  {
    id: 'cat_in_bag',
    name: 'Кот в мешке',
    emoji: '🎒',
    level: 'жёсткий',
    rounds: [1],
    target: 'team',
    instant: false,
    description: 'Отвечает только выбранная команда. Верно — плюс цена вопроса, неверно — минус цена вопроса.',
  },
  {
    id: 'auction',
    name: 'Аукцион',
    emoji: '🔨',
    level: 'жёсткий',
    rounds: [1],
    target: 'team',
    instant: false,
    description: 'Ведущий назначает команду и ставку. Верно — плюс ставка, неверно — минус ставка вместо цены вопроса.',
  },
  {
    id: 'plus_minus',
    name: 'Плюс на минус',
    emoji: '➕➖',
    level: 'жёсткий',
    rounds: [1],
    target: 'team',
    instant: true,
    description: 'Счёт выбранной команды меняет знак: +500 становится −500, а −500 становится +500.',
  },
  {
    id: 'swap_scores',
    name: 'Обмен счётом',
    emoji: '🔄',
    level: 'жёсткий',
    rounds: [1],
    target: 'teams',
    instant: true,
    description: 'Две выбранные команды сразу меняются счётом местами.',
  },
  {
    id: 'immunity',
    name: 'Иммунитет',
    emoji: '🛡️',
    level: 'баланс',
    rounds: [2],
    target: 'team',
    instant: false,
    description: 'Неверный ответ выбранной команды в этом вопросе не штрафуется. Остальные команды играют обычным образом.',
  },
  {
    id: 'double',
    name: 'Удвоение',
    emoji: '✖️2',
    level: 'баланс',
    rounds: [2],
    target: 'none',
    instant: false,
    description: 'Верный ответ приносит двойную цену вопроса. Неверный ответ отнимает обычную цену.',
  },
  {
    id: 'speed_bonus',
    name: 'Бонус за скорость',
    emoji: '⚡',
    level: 'баланс',
    rounds: [2],
    target: 'none',
    instant: false,
    description: 'Первая команда, нажавшая кнопку на этом вопросе, сразу получает +100 очков независимо от ответа.',
  },
];

export const MODIFIER_MAP = Object.fromEntries(MODIFIERS.map((modifier) => [modifier.id, modifier]));

export const modifiersForRound = (roundIndex) =>
  MODIFIERS.filter((modifier) => modifier.rounds.includes(roundIndex));

export const modifierById = (id) => MODIFIER_MAP[id] || null;
