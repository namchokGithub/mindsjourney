/** Index of the first value that is greater than or equal to `target`. */
export function lowerBound(values: ArrayLike<number>, target: number, end = values.length): number {
  let low = 0;
  let high = end;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Index of the first value that is greater than `target`. */
export function upperBound(values: ArrayLike<number>, target: number, end = values.length): number {
  let low = 0;
  let high = end;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}
