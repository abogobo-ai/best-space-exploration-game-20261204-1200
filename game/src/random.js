// random.js — a tiny seeded random source. Every world in Starward Survey is
// grown from one seed with this generator, so the same seed always grows the
// same sector: the screenshot scenes replay exactly, and a player who quotes
// a seed can hand the same sky to a friend.

/** mulberry32: a fast 32-bit seeded generator with a decent spread. */
export function makeRng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** Float in [0, 1). */
    next,
    /** Float in [min, max). */
    range: (min, max) => min + next() * (max - min),
    /** Integer in [min, max], both ends included. */
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    /** One item of a non-empty array. */
    pick: (items) => items[Math.floor(next() * items.length)],
    /** Up to n items of the array, drawn without replacement, in draw order. */
    sample: (items, n) => {
      const pool = [...items];
      const out = [];
      while (pool.length > 0 && out.length < n) {
        out.push(pool.splice(Math.floor(next() * pool.length), 1)[0]);
      }
      return out;
    },
    /** True with probability p. */
    chance: (p) => next() < p,
  };
}

/** A short stable hash of a string, for turning a typed seed into a number. */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
