/** A name on the screen, in pixels. `y` is its middle and `x` its left side. */
export type LabelBox = { x: number; y: number; width: number };

/**
 * Space that is taken on the screen. City and place names choose first, then street names, then
 * points of interest. The versions go up when the names change.
 */
export const labelSpace = {
  boxes: [] as LabelBox[],
  boxesVersion: 0,
  /** The badges of the private areas. They come before all names. */
  privateAreas: [] as LabelBox[],
  /** Points along the street names. */
  streets: [] as { x: number; y: number }[],
  streetsVersion: 0,
};
