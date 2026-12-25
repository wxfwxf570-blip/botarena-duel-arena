// Seeded pseudo-random generator: the same seed text always yields the same stream,
// so a duel is fully reproducible from its seed. No Math.random anywhere in BotArena.
export function hashSeedText(seedText) {
  let h = 2166136261 >>> 0;
  const s = String(seedText);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeSeededRandom(seedText) {
  let state = hashSeedText(seedText) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomIntBetween(rng, low, high) {
  return low + Math.floor(rng() * (high - low + 1));
}
