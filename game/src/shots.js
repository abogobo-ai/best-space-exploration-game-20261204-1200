// shots.js — the screenshot scenes behind ?shot=survey|chart|discovery|title.
// Each scene flies the real game forward from a fresh sector with a simple
// autopilot — steer at the nearest unsurveyed world, brake into its reach,
// scan, hold station and work it — so every screenshot is a frame the game
// itself produced, and the same seed always stages the same frame.

import { STARDATE_SECONDS, VIEW } from './config.js';
import { allPlanets, buildGalaxy, stepGalaxy } from './galaxy.js';
import { applyEvent, makeBoard } from './contracts.js';
import { dockAtStation, hazardStep, makeShip, stepShip } from './ship.js';
import { fireScan, logLine, makeSurvey, stepSurvey, workTarget } from './survey.js';

const STEP = 1 / 20;

/** A fresh staged state before any flying: exported for staging probes. */
export function freshStagedState(seed) {
  const galaxy = buildGalaxy(seed);
  stepGalaxy(galaxy, 0);
  const ship = makeShip(galaxy.station.x + 90, galaxy.station.y + 40);
  const survey = makeSurvey();
  logLine(survey, 0, 'Meridian Skiff away. The Reach is uncharted past the home system.', 'note');
  logLine(survey, 0, 'Board posted: three contracts. Fuel 100, hull 100, credits 40.', 'note');
  return {
    screen: 'play', endKind: null, t: 0, stardate: 0, lastTick: 0,
    galaxy, ship, survey, board: makeBoard(seed, galaxy), contractsDone: 0,
    cam: { x: 0, y: 0, zoom: 0.92, t: 0 }, nav: null, navBody: null,
    banner: null, hint: '', dockLatch: false, seed,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The autopilot's current destination: work, home for fuel, or the nearest unsurveyed world. An explicit intent (a giant to top up at) wins over wandering. */
function pilotTarget(state, intent = null) {
  const { ship, galaxy } = state;
  const working = workTarget(ship, galaxy);
  // Never hold station inside a corona's reach: an opportunistic survey on
  // the star side of an inner world would cook the hull while it works.
  const inCorona = galaxy.systems.some((s) => Math.hypot(ship.x - s.x, ship.y - s.y) < s.radius + 120);
  if (working && !inCorona) return { body: working.planet || working.field, hold: true };
  if (intent) return { body: intent, hold: false };
  if (ship.fuel < 26) return { body: galaxy.station, hold: false };
  // Push outward first: a world in an uncharted system charts that system on
  // the way in. Only when every system is charted does the pilot mop up.
  let best = null;
  let bestD = Infinity;
  for (const pass of [false, true]) {
    for (const system of galaxy.systems) {
      if (system.charted !== pass) continue;
      for (const planet of system.planets) {
        if (planet.surveyed) continue;
        const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
        if (d < bestD) { bestD = d; best = planet; }
      }
    }
    if (best) break;
  }
  return { body: best || galaxy.station, hold: false };
}

function pilotControls(state, target) {
  const { ship } = state;
  const body = target.body;
  let dx = body.x - ship.x;
  let dy = body.y - ship.y;
  // Give every star a wide berth: a straight line through a corona cooks the hull.
  for (const system of state.galaxy.systems) {
    const sx = ship.x - system.x;
    const sy = ship.y - system.y;
    const sd = Math.hypot(sx, sy);
    const berth = system.radius + 150;
    if (sd > 1 && sd < berth && body !== system) {
      const push = (berth - sd) * 1.1;
      dx += (sx / sd) * push;
      dy += (sy / sd) * push;
    }
  }
  const dist = Math.hypot(body.x - ship.x, body.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const diff = angleDiff(Math.atan2(dy, dx), ship.angle);
  const controls = { turn: 0, thrust: false, brake: false, work: false };
  if (target.hold) {
    controls.brake = speed > 12;
    controls.work = true;
    return controls;
  }
  controls.turn = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
  const stopAt = (body.radius || 30) + 42;
  if (Math.abs(diff) < 0.45 && dist > stopAt) controls.thrust = true;
  if (dist < stopAt + speed * 0.9) controls.brake = true;
  return controls;
}

/** One simulated frame of flight, with the same event routing as the live game. Exported for staging probes. */
export function flyStep(state, intent = null) {
  const dt = STEP;
  state.t += dt;
  state.stardate = state.t / STARDATE_SECONDS;
  stepGalaxy(state.galaxy, state.t);
  const { ship, galaxy, survey } = state;
  const target = pilotTarget(state, intent);
  const controls = pilotControls(state, target);
  stepShip(ship, dt, controls);
  hazardStep(ship, galaxy, dt);
  for (const system of galaxy.systems) {
    if (!system.charted && Math.hypot(ship.x - system.x, ship.y - system.y) < 700) {
      system.charted = true;
      const n = galaxy.systems.filter((s) => s.charted).length;
      logLine(survey, state.stardate, `Entered ${system.name} — system charted (${n}/${galaxy.systems.length}).`, 'find');
      applyEvent(state.board, { type: 'chart', totalCharted: n }, ship, state.stardate);
    }
  }
  const nearStation = Math.hypot(ship.x - galaxy.station.x, ship.y - galaxy.station.y) < 120;
  if (nearStation && ship.fuel < 40 && !state.dockLatch) {
    state.dockLatch = true;
    dockAtStation(ship);
    logLine(survey, state.stardate, 'Docked at Meridian Station — tanks filled, hull patched.', 'note');
  }
  if (!nearStation) state.dockLatch = false;
  // Scan whenever an unnamed body is inside the pulse's reach.
  const unnamed = allPlanets(galaxy).some((p) => !p.scanned && Math.hypot(p.x - ship.x, p.y - ship.y) < 430);
  if (unnamed) fireScan(survey, ship);
  const events = stepSurvey(survey, ship, galaxy, dt, controls.work && !nearStation);
  for (const event of events) {
    if (event.type === 'scanned') {
      logLine(survey, state.stardate, `Scan names ${event.planet.name} — ${event.planet.epithet}.`, 'note');
    } else if (event.type === 'find') {
      logLine(survey, state.stardate, event.line, 'find');
      state.banner = { title: 'DISCOVERY LOGGED', line: event.line, until: state.t + 9999 };
      applyEvent(state.board, { type: 'survey', trait: event.planet.trait }, ship, state.stardate);
      if (event.find === 'ruins') applyEvent(state.board, { type: 'artifact' }, ship, state.stardate);
      applyEvent(state.board, { type: 'data', amount: event.dataGain }, ship, state.stardate);
      if (event.find === 'beacon') {
        let revealed = 0;
        for (const system of galaxy.systems) {
          if (!system.charted && revealed < 3) { system.charted = true; revealed += 1; }
        }
      }
    }
  }
  state.cam.x = ship.x - VIEW.width / 2 / state.cam.zoom;
  state.cam.y = ship.y - VIEW.height / 2 / state.cam.zoom;
  state.cam.t = state.t;
}

function frameCamera(state) {
  const far = state.galaxy.systems.find((s) => !s.charted) || state.galaxy.systems[0];
  state.navBody = far;
  state.nav = { x: far.x, y: far.y };
  state.hint = 'W thrust · SPACE scan · E work · TAB chart · click a body for a nav target';
}

/**
 * Stage the named scene and return the state to draw. survey: a rich
 * mid-flight frame after real exploration. chart: the same run, chart open.
 * discovery: frozen mid-survey with the work ring closing. title: the title.
 */
export function stageShot(name, seed) {
  const state = freshStagedState(seed);
  if (name === 'title') {
    state.screen = 'title';
    for (let i = 0; i < 90; i += 1) flyStep(state);
    state.screen = 'title';
    frameCamera(state);
    return state;
  }
  if (name === 'discovery') {
    // Fly a real expedition first (log filled, at least one discovery in
    // hand), then freeze mid-survey on the next world with the ring closing.
    for (let i = 0; i < 9000; i += 1) {
      flyStep(state);
      const w = state.survey.work;
      if (state.survey.discoveries >= 2 && w && w.target.mode === 'survey' && w.progress > 0.4 && w.progress < 0.85) break;
    }
    // A pulse caught mid-flight; set its radius directly so the frozen work
    // ring survives (stepSurvey with no work held would clear it).
    if (fireScan(state.survey, state.ship)) state.survey.pulse.r = 215;
    frameCamera(state);
    return state;
  }
  const steps = name === 'chart' ? 5200 : 4200;
  for (let i = 0; i < steps; i += 1) flyStep(state);
  // Top the tank up at the nearest gas giant, so the frame shows a ship
  // still rich in choices: fly there with intent and let the scoop work.
  if (state.ship.fuel < 66) {
    let giant = null;
    let bestD = Infinity;
    for (const planet of allPlanets(state.galaxy)) {
      if (planet.trait !== 'giant' && planet.trait !== 'ringed') continue;
      const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y);
      if (d < bestD) { bestD = d; giant = planet; }
    }
    if (giant) {
      for (let i = 0; i < 2400 && state.ship.fuel < 68; i += 1) flyStep(state, giant);
    }
  }
  // A fresh pulse in the frame, so the scan reads at a glance.
  state.survey.pulse = { x: state.ship.x, y: state.ship.y, r: 300 };
  frameCamera(state);
  if (name === 'chart') state.screen = 'chart';
  return state;
}
