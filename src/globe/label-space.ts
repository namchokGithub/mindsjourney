/** A name on the screen, in pixels. `y` is its middle and `x` its left side. */
export type LabelBox = { x: number; y: number; width: number };

/** Space that city and place names take. Street names stay out of it. */
export const labelSpace: { boxes: LabelBox[] } = { boxes: [] };
