/**
 * Automatic question modifiers are disabled.
 *
 * The old modifier fields remain in the room/engine only so rooms saved by an
 * older version can be normalized without resurrecting a modifier. All source
 * SIQ cards remain in the deck; cards with sourceKind="modifier" are ordinary
 * imported questions with a neutral dot in the UI.
 */
export const MODIFIER_ROUNDS = [];
export const MODIFIERS = [];
export const MODIFIER_MAP = Object.fromEntries([]);

export const modifiersForRound = () => [];
export const eventsForRound = () => [];
export const modifierById = () => null;
export const isEventModifier = () => false;
