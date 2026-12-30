export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function rootMeanSquare(samples) {
  const sumOfSquares = samples.reduce((sum, value) => sum + value * value, 0);
  return Math.sqrt(sumOfSquares / samples.length);
}

/** Position of the extremum of the parabola through the three points around `index`. */
export function parabolicInterpolation(values, index) {
  const [before, center, after] = [values[index - 1], values[index], values[index + 1]];
  const curvature = before - 2 * center + after;
  return curvature === 0 ? index : index + (before - after) / (2 * curvature);
}
