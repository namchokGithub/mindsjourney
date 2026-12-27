/** Long enough for the globe to fade in over the ring. Matches `duration-700`. */
const FADE_MS = 700;

/** Removes the ring in index.html that holds the place of the globe. */
export function removeBootRing() {
  window.setTimeout(() => document.getElementById('boot')?.remove(), FADE_MS);
}
