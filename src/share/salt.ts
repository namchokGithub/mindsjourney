const KEY = 'mindsjourney.share-salt';

/** A random text that stays the same on this device. See `hidePlaces`. */
export function readShareSalt(): string {
  const saved = localStorage.getItem(KEY);
  if (saved) return saved;
  const salt = crypto.getRandomValues(new Uint32Array(4)).join('-');
  localStorage.setItem(KEY, salt);
  return salt;
}
