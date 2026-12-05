// survey.js — the explorer's verbs. A scan pulse rolls out from the ship and
// names whatever it touches; holding station beside a scanned body works
// it — survey a world, scoop a giant's sky for fuel, cut ore from a rich
// rock — and a finished survey opens the discovery the galaxy hid there.
// Everything found is written to the ship's log, the record the whole game
// is judged by.

import { FIND, SCAN, WORLD } from './config.js';
import { TRAITS } from './galaxy.js';

export function makeSurvey() {
  return {
    pulse: null, // {x, y, r} while a scan ring is travelling
    cooldown: 0,
    rangeBonus: 0, // a fitted relic widens every later pulse by this much
    work: null, // {planet|field, progress} while E is held in range
    log: [],
    discoveries: 0,
  };
}

/** Stamp a line into the log with its stardate; the log keeps the last 40. */
export function logLine(survey, stardate, text, kind = 'note') {
  survey.log.push({ stardate: Math.floor(stardate), text, kind });
  if (survey.log.length > 40) survey.log.shift();
}

/** Fire a scan pulse if the cooldown has run down and the tank can pay. */
export function fireScan(survey, ship) {
  if (survey.cooldown > 0 || ship.fuel < SCAN.cost) return false;
  ship.fuel -= SCAN.cost;
  survey.cooldown = SCAN.cooldown;
  survey.pulse = { x: ship.x, y: ship.y, r: 12 };
  return true;
}

/**
 * Advance the pulse and the work-in-progress. Returns events for main.js to
 * route: {type:'scanned', planet}, {type:'find', planet, find},
 * {type:'scooped'|'mined', amount}.
 */
export function stepSurvey(survey, ship, galaxy, dt, working) {
  const events = [];
  if (survey.cooldown > 0) survey.cooldown -= dt;
  if (survey.pulse) {
    const reach = SCAN.radius + survey.rangeBonus;
    survey.pulse.r += (reach / SCAN.growSeconds) * dt;
    for (const system of galaxy.systems) {
      for (const planet of system.planets) {
        if (!planet.scanned && Math.hypot(planet.x - survey.pulse.x, planet.y - survey.pulse.y) <= survey.pulse.r) {
          planet.scanned = true;
          events.push({ type: 'scanned', planet });
        }
      }
    }
    if (survey.pulse.r >= reach) survey.pulse = null;
  }
  survey.work = null;
  if (working) {
    const target = workTarget(ship, galaxy);
    if (target) {
      const prev = survey.workingOn;
      const progress = prev && prev.key === target.key ? prev.progress + dt / SCAN.workSeconds : dt / SCAN.workSeconds;
      survey.workingOn = { key: target.key, progress };
      survey.work = { target, progress };
      if (target.mode === 'scoop') {
        const drawn = Math.min(WORLD.scoopRate * dt, ship.maxFuel - ship.fuel);
        ship.fuel += drawn;
        if (drawn > 0) events.push({ type: 'scooped', amount: drawn });
      } else if (target.mode === 'mine') {
        ship.ore += WORLD.mineRate * dt;
        events.push({ type: 'mined', amount: WORLD.mineRate * dt });
      } else if (progress >= 1) {
        survey.workingOn = null;
        survey.work = null;
        events.push(finishSurvey(survey, ship, target.planet));
      }
    } else {
      survey.workingOn = null;
    }
  } else {
    survey.workingOn = null;
  }
  return events;
}

/** What holding E would work right now, if anything: the nearest workable body in range. */
export function workTarget(ship, galaxy) {
  let best = null;
  for (const system of galaxy.systems) {
    for (const planet of system.planets) {
      const d = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.radius;
      if (d > SCAN.surveyRange) continue;
      if (planet.trait === 'giant' || planet.trait === 'ringed') {
        if (!best || d < best.d) best = { mode: 'scoop', planet, key: `scoop-${planet.id}`, d };
      } else if (planet.scanned && !planet.surveyed) {
        if (!best || d < best.d) best = { mode: 'survey', planet, key: `survey-${planet.id}`, d };
      } else if (planet.surveyed && planet.find === FIND.VEINS && !planet.worked) {
        if (!best || d < best.d) best = { mode: 'mine', planet, key: `mine-${planet.id}`, d };
      }
    }
  }
  for (const field of galaxy.fields) {
    if (!field.rich) continue;
    const d = Math.hypot(field.x - ship.x, field.y - ship.y) - field.radius * 0.4;
    if (d <= SCAN.surveyRange && (!best || d < best.d)) {
      best = { mode: 'mine', field, key: `field-${field.id}`, d };
    }
  }
  return best;
}

const FIND_LINES = {
  [FIND.LIFE]: (p) => `LIFE SIGNS on ${p.name} — ${p.epithet}. Chlorophyll haze in the spectroscope; the crew goes quiet.`,
  [FIND.RUINS]: (p) => `RUINS on ${p.name} — ${p.epithet}. A dead city's grid under the dust; an artifact comes aboard.`,
  [FIND.CACHE]: (p) => `FUEL CACHE on ${p.name} — ${p.epithet}. A prospector's buried tanks, still sound. +18 fuel.`,
  [FIND.VEINS]: (p) => `RICH VEINS on ${p.name} — ${p.epithet}. Ore bright enough to mine: hold E to cut it.`,
  [FIND.BEACON]: (p) => `ANCIENT BEACON on ${p.name} — ${p.epithet}. It wakes, and charts three systems for us.`,
  [FIND.RELIC]: (p) => `FROZEN RELIC on ${p.name} — ${p.epithet}. Fitted to the drive: scan range widened for good.`,
  [FIND.GARDEN]: (p) => `XENO GARDEN on ${p.name} — ${p.epithet}. Crystal blooms that chime in the solar wind. Rare data.`,
  [FIND.NOTHING]: (p) => `${p.name} surveyed — ${p.epithet}. Honest rock and weather; the data still sells.`,
};

/** Resolve a finished survey: pay its data, apply its discovery, write the log. */
export function finishSurvey(survey, ship, planet) {
  planet.surveyed = true;
  survey.discoveries += 1;
  const dataGain = planet.find === FIND.GARDEN ? 3 : planet.find === FIND.LIFE ? 2 : 1;
  ship.data += dataGain;
  ship.dataCarriedTotal += dataGain;
  const find = planet.find;
  if (find === FIND.LIFE) ship.science += 6;
  if (find === FIND.GARDEN) ship.science += 5;
  if (find === FIND.RUINS) { ship.artifacts += 1; ship.science += 4; }
  if (find === FIND.CACHE) ship.fuel = Math.min(ship.maxFuel, ship.fuel + 18);
  if (find === FIND.RELIC) { ship.science += 3; survey.rangeBonus += 90; }
  return { type: 'find', planet, find, line: FIND_LINES[find](planet), traitLabel: TRAITS[planet.trait].label, dataGain };
}
