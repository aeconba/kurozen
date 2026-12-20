/**
 * Turns smooth brightness values (0–255, fractional) into bytes without visible
 * steps. A dark, slow gradient rounded straight to 8 bits shows as rings or
 * blocks; adding a tiny triangular noise (±1 level) before rounding hides the
 * steps while keeping the average brightness. The noise is seeded, so the same
 * input always gives the same bytes.
 */
export const ditherToBytes = (values: ArrayLike<number>, seed = 1): Uint8ClampedArray => {
  const out = new Uint8ClampedArray(values.length);
  let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < values.length; i++) {
    const noise = next() + next() - 1;
    out[i] = Math.round((values[i] ?? 0) + noise);
  }
  return out;
};
