/** Returns only the listed keys of `source` whose values are finite numbers. */
export function pickFiniteNumbers(source, keys) {
  return Object.fromEntries(
    keys.filter((key) => Number.isFinite(source?.[key])).map((key) => [key, source[key]]),
  );
}
