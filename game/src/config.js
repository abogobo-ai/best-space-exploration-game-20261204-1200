// config.js — every constant that shapes Starward Survey lives here: the
// sector's size, the ship's handling, what a scan costs, what a discovery
// pays. Tuning the game means editing this file and nothing else.

export const VIEW = { width: 1280, height: 720 };

/** The sector is one wide sheet of space; the camera shows a slice of it. */
export const SECTOR = { width: 9200, height: 6400, systems: 14 };

export const SHIP = {
  radius: 13,
  turnRate: 3.4, // radians per second
  thrust: 265, // units per second squared
  brakeDamp: 2.6, // velocity multiplier strength while braking
  maxFuel: 100,
  thrustBurn: 1.55, // fuel per second at full thrust
  scanCost: 1,
  startCredits: 40,
};

/** One stardate ticks by every STARDATE_SECONDS of flight. */
export const STARDATE_SECONDS = 18;

export const SCAN = {
  cost: 1, // fuel per pulse
  radius: 560, // how far a pulse reaches
  growSeconds: 0.9, // how long the ring takes to get there
  cooldown: 1.1,
  surveyRange: 150, // how close a body must be to work it
  workSeconds: 2.6, // holding E this long finishes a survey, scoop or mine
};

export const WORLD = {
  starDanger: 26, // hull heat per second at the heart of a star's corona
  asteroidDamage: 9,
  scoopRate: 9, // fuel per second drawn from a gas giant
  mineRate: 1, // ore per second cut from a rich body or a rock field
  refuelPrice: 1, // credits per unit of fuel at the station
  repairPrice: 2, // credits per point of hull at the station
  orePrice: 6, // credits per unit of ore sold at the station
  dataPrice: 4, // credits per unit of raw data sold at the station
};

/** Discovery kinds: what a finished survey can turn out to be. */
export const FIND = {
  LIFE: 'life',
  RUINS: 'ruins',
  CACHE: 'cache',
  VEINS: 'veins',
  BEACON: 'beacon',
  RELIC: 'relic',
  GARDEN: 'garden',
  NOTHING: 'plain',
};

export const COLOURS = {
  space: '#05070f',
  panel: 'rgba(8, 14, 26, 0.82)',
  panelEdge: '#2b4a6b',
  ink: '#d7e7f5',
  dim: '#7d99b4',
  accent: '#6ee7c8',
  warn: '#ffb454',
  bad: '#ff6d5a',
  gold: '#ffd76e',
};
