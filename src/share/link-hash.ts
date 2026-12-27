/** In its own file, because the first screen needs it and the rest of the card code can wait. */
export const CARD_HASH = '#card=';

/** The data of a card link, or null when the address has none. */
export const readCardData = (hash: string): string | null =>
  hash.startsWith(CARD_HASH) ? hash.slice(CARD_HASH.length) : null;
