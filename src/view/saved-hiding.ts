import {
  DEFAULT_HIDDEN_RADIUS_KM,
  HIDDEN_RADII_KM,
  type HiddenRadiusKm,
} from '@/domain/hidden-ground';

const SALT_KEY = 'mindsjourney.share-salt';
const KEY = 'mindsjourney.hide-home';
const RADIUS_KEY = 'mindsjourney.hide-radius';

/** Home and work are hidden until the user turns that off. */
export const readHiding = (): boolean => localStorage.getItem(KEY) !== 'off';

export const saveHiding = (isHiding: boolean) => localStorage.setItem(KEY, isHiding ? 'on' : 'off');

export const readRadiusKm = (): HiddenRadiusKm =>
  HIDDEN_RADII_KM.find((km) => String(km) === localStorage.getItem(RADIUS_KEY)) ??
  DEFAULT_HIDDEN_RADIUS_KM;

export const saveRadiusKm = (km: HiddenRadiusKm) => localStorage.setItem(RADIUS_KEY, String(km));

/** A random text that stays the same on this device. See `findHiddenCircles`. */
export function readSalt(): string {
  const saved = localStorage.getItem(SALT_KEY);
  if (saved) return saved;
  const salt = crypto.getRandomValues(new Uint32Array(4)).join('-');
  localStorage.setItem(SALT_KEY, salt);
  return salt;
}
