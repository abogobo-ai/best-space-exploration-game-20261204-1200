// galaxy.js — grows one sector of space from a seed: fourteen star systems
// spread over the sheet, each with its own planets, plus drifting rock
// fields and the home station. Every planet carries a hidden discovery,
// decided here and revealed only by a survey, so the map is honest: what a
// player finds was always there.

import { FIND, SECTOR } from './config.js';
import { makeRng } from './random.js';

const STAR_A = ['Ke', 'Ve', 'An', 'Tor', 'Mi', 'Ra', 'Uth', 'Er', 'Bel', 'Cor', 'Dra', 'Fen', 'Gal', 'Hel', 'Ka', 'Lyr', 'Mor', 'Nyx', 'Or', 'Pha', 'Rho', 'Sel', 'Thal', 'Vey', 'Xan', 'Zel', 'Io', 'Ur'];
const STAR_B = ['vara', 'ndis', 'theon', 'mir', 'os', 'ek', 'ora', 'is', 'une', 'ar', 'oth', 'essa', 'ion', 'arath', 'ume', 'ex'];
const EPITHETS = ['the Glass Desert', 'the Drowned Choir', 'the Ember Shore', 'the Silent Orchard', 'the Howling Deep', 'the Gilded Wastes', 'the Marble Tombs', 'the Singing Ice', 'the Velvet Dark', 'the Broken Crown', 'the Patient Garden', 'the Iron Bloom', 'the Hollow Star', 'the Amber Expanse', 'the Weeping Sands', 'the Cold Cathedral'];
const ROMAN = ['I', 'II', 'III', 'IV'];

export const TRAITS = {
  ocean: { label: 'Ocean world', colour: '#3f8fe0', deep: '#173f6e' },
  jungle: { label: 'Jungle world', colour: '#43b06a', deep: '#14402a' },
  desert: { label: 'Desert world', colour: '#d9a45b', deep: '#6e4517' },
  ice: { label: 'Ice world', colour: '#bcd9ea', deep: '#4a6d85' },
  volcanic: { label: 'Volcanic world', colour: '#e0643f', deep: '#571f10' },
  barren: { label: 'Barren world', colour: '#9a8f83', deep: '#3d382f' },
  crystal: { label: 'Crystal world', colour: '#c39bf0', deep: '#4b2a70' },
  swamp: { label: 'Swamp world', colour: '#7d9b4e', deep: '#2c3d18' },
  giant: { label: 'Gas giant', colour: '#d9b380', deep: '#7a5a2e' },
  ringed: { label: 'Ringed giant', colour: '#a8c6e0', deep: '#3e5a78' },
};
const TRAIT_KEYS = Object.keys(TRAITS);
const GIANT_KEYS = ['giant', 'ringed'];

/** The finds a survey can make, weighted so a plain world is common. */
const FIND_TABLE = [
  [FIND.NOTHING, 30], [FIND.VEINS, 16], [FIND.LIFE, 12], [FIND.CACHE, 12],
  [FIND.RUINS, 10], [FIND.GARDEN, 8], [FIND.RELIC, 6], [FIND.BEACON, 6],
];

function rollFind(rng) {
  let total = 0;
  for (const [, w] of FIND_TABLE) total += w;
  let roll = rng.next() * total;
  for (const [kind, w] of FIND_TABLE) {
    roll -= w;
    if (roll <= 0) return kind;
  }
  return FIND.NOTHING;
}

function starName(rng) {
  return rng.pick(STAR_A) + rng.pick(STAR_B);
}

/**
 * Build the whole sector. Returns plain data only — positions, bodies and
 * fields — while ship.js and survey.js own everything that moves or pays.
 */
export function buildGalaxy(seed) {
  const rng = makeRng(seed);
  const systems = [];
  const margin = 620;
  let guard = 0;
  while (systems.length < SECTOR.systems && guard < 900) {
    guard += 1;
    const x = rng.range(margin, SECTOR.width - margin);
    const y = rng.range(margin, SECTOR.height - margin);
    if (systems.some((s) => Math.hypot(s.x - x, s.y - y) < 1450)) continue;
    const name = starName(rng);
    const planets = [];
    const count = rng.int(2, 4);
    const epithets = rng.sample(EPITHETS, count); // one voice per system: no shared epithets at home
    for (let i = 0; i < count; i += 1) {
      const giant = i === count - 1 && rng.chance(0.55);
      const trait = giant ? rng.pick(GIANT_KEYS) : rng.pick(TRAIT_KEYS.filter((k) => !GIANT_KEYS.includes(k)));
      planets.push({
        id: `${systems.length}-${i}`,
        name: `${name} ${ROMAN[i]}`,
        epithet: epithets[i],
        trait,
        orbit: 190 + i * 128 + rng.range(-24, 24),
        angle: rng.range(0, Math.PI * 2),
        speed: rng.range(0.008, 0.02) * (rng.chance(0.2) ? -1 : 1),
        radius: giant ? rng.int(40, 52) : rng.int(20, 32),
        find: rollFind(rng),
        scanned: false,
        surveyed: false,
        worked: false,
        x: 0,
        y: 0,
      });
    }
    systems.push({
      id: systems.length,
      name,
      x,
      y,
      hue: rng.pick(['#ffd76e', '#ffb454', '#eaf4ff', '#cfe4ff', '#ff9d6e']),
      radius: rng.int(30, 44),
      planets,
      charted: false,
    });
  }
  // The home system sits near the middle of the sheet and holds the station.
  const home = systems.reduce((best, s) => {
    const d = Math.hypot(s.x - SECTOR.width / 2, s.y - SECTOR.height / 2);
    return d < best.d ? { s, d } : best;
  }, { s: systems[0], d: Infinity }).s;
  const station = { systemId: home.id, name: 'Meridian Station', orbit: 330, angle: 0.8, x: 0, y: 0 };
  home.charted = true;
  // Rock fields drift between the systems; some are rich enough to mine.
  const fields = [];
  for (let i = 0; i < 9; i += 1) {
    fields.push({
      id: i,
      x: rng.range(300, SECTOR.width - 300),
      y: rng.range(300, SECTOR.height - 300),
      radius: rng.int(120, 210),
      rich: rng.chance(0.45),
      rocks: Array.from({ length: 16 }, () => ({
        dx: rng.range(-1, 1),
        dy: rng.range(-1, 1),
        r: rng.range(4, 13),
        spin: rng.range(-0.6, 0.6),
      })),
    });
  }
  return { seed, systems, home, station, fields };
}

/** Advance every orbit by dt seconds and refresh the flat x/y of each body. */
export function stepGalaxy(galaxy, t) {
  for (const system of galaxy.systems) {
    for (const planet of system.planets) {
      const a = planet.angle + t * planet.speed;
      planet.x = system.x + Math.cos(a) * planet.orbit;
      planet.y = system.y + Math.sin(a) * planet.orbit;
    }
  }
  const home = galaxy.systems[galaxy.station.systemId];
  galaxy.station.x = home.x + Math.cos(galaxy.station.angle + t * 0.012) * galaxy.station.orbit;
  galaxy.station.y = home.y + Math.sin(galaxy.station.angle + t * 0.012) * galaxy.station.orbit;
}

/** Every planet in the sector, flat, for scans and proximity checks. */
export function allPlanets(galaxy) {
  const out = [];
  for (const system of galaxy.systems) for (const planet of system.planets) out.push(planet);
  return out;
}
