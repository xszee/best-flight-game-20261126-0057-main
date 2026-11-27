// A small seeded random number generator (mulberry32): the same seed gives the
// same world, which is what makes the screenshot scenes repeatable. The value
// noise below is built on it, so the islands never change between runs.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth 2D value noise in [-1, 1]. A fixed permutation-free hash of the cell
 * corners, bilinearly smoothed, so it needs no tables and never allocates.
 */
export function valueNoise(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const sx = xf * xf * (3 - 2 * xf);
  const sz = zf * zf * (3 - 2 * zf);
  const h00 = hash2(xi, zi);
  const h10 = hash2(xi + 1, zi);
  const h01 = hash2(xi, zi + 1);
  const h11 = hash2(xi + 1, zi + 1);
  const a = h00 + (h10 - h00) * sx;
  const b = h01 + (h11 - h01) * sx;
  return (a + (b - a) * sz) * 2 - 1;
}

function hash2(x, z) {
  let n = (x * 374761393 + z * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Fractal noise: two octaves of value noise, the second half the strength. */
export function fbm(x, z) {
  return valueNoise(x, z) * 0.67 + valueNoise(x * 2.13 + 7.7, z * 2.13 - 3.1) * 0.33;
}
