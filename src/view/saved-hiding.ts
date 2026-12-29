const SALT_KEY = 'mindsjourney.share-salt';
const KEY = 'mindsjourney.hide-home';

/** Home and work are hidden until the user turns that off. */
export const readHiding = (): boolean => localStorage.getItem(KEY) !== 'off';

export const saveHiding = (isHiding: boolean) => localStorage.setItem(KEY, isHiding ? 'on' : 'off');

/** A random text that stays the same on this device. See `findHiddenCenters`. */
export function readSalt(): string {
  const saved = localStorage.getItem(SALT_KEY);
  if (saved) return saved;
  const salt = crypto.getRandomValues(new Uint32Array(4)).join('-');
  localStorage.setItem(SALT_KEY, salt);
  return salt;
}
