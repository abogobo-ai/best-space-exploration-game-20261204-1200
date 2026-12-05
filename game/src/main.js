// main.js — boots Starward Survey and runs it: the screen state machine
// (title, flight, chart, endings), the frame loop, and the routing of every
// event the other files raise — a system charted, a discovery logged, a
// contract paid — into banners, log lines and sounds. The rules live in
// galaxy.js, ship.js, survey.js and contracts.js; this file conducts them.

import { SCAN, STARDATE_SECONDS, VIEW } from './config.js';
import { allPlanets, buildGalaxy, stepGalaxy } from './galaxy.js';
import { applyEvent, expireBoard, makeBoard, refreshBoard } from './contracts.js';
import { dockAtStation, hazardStep, makeShip, stepShip } from './ship.js';
import { fireScan, logLine, makeSurvey, stepSurvey, workTarget } from './survey.js';
import { makeInput } from './input.js';
import { drawChart, drawPlay, drawScreen } from './render.js';
import { sound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

function newGame(seed) {
  const galaxy = buildGalaxy(seed);
  stepGalaxy(galaxy, 0);
  const ship = makeShip(galaxy.station.x + 90, galaxy.station.y + 40);
  const survey = makeSurvey();
  const board = makeBoard(seed, galaxy);
  const state = {
    screen: 'title',
    endKind: null,
    t: 0,
    stardate: 0,
    lastTick: 0,
    galaxy,
    ship,
    survey,
    board,
    contractsDone: 0,
    cam: { x: 0, y: 0, zoom: 0.92, t: 0 },
    nav: null,
    navBody: null,
    banner: null,
    hint: '',
    dockLatch: false,
    seed,
  };
  logLine(survey, 0, 'Meridian Skiff away. The Reach is uncharted past the home system.', 'note');
  logLine(survey, 0, 'Board posted: three contracts. Fuel 100, hull 100, credits 40.', 'note');
  return state;
}

function showBanner(state, title, line, seconds = 4.2) {
  state.banner = { title, line, until: state.t + seconds };
}

function chartedCount(state) {
  return state.galaxy.systems.filter((s) => s.charted).length;
}

function routeEvent(state, event) {
  const { ship, survey } = state;
  if (event.type === 'scanned') {
    logLine(survey, state.stardate, `Scan names ${event.planet.name} — ${event.planet.epithet}.`, 'note');
    sound.scanned();
  } else if (event.type === 'find') {
    logLine(survey, state.stardate, event.line, 'find');
    showBanner(state, 'DISCOVERY LOGGED', event.line);
    sound.find(event.find !== 'plain');
    const done = [
      ...applyEvent(state.board, { type: 'survey', trait: event.planet.trait }, ship, state.stardate),
      ...(event.find === 'ruins' ? applyEvent(state.board, { type: 'artifact' }, ship, state.stardate) : []),
      ...applyEvent(state.board, { type: 'data', amount: event.dataGain }, ship, state.stardate),
    ];
    for (const c of done) contractPaid(state, c);
    if (event.find === 'beacon') {
      let revealed = 0;
      for (const system of state.galaxy.systems) {
        if (!system.charted && revealed < 3) {
          system.charted = true;
          revealed += 1;
        }
      }
      logLine(survey, state.stardate, 'The beacon charts three systems on the sector chart.', 'find');
    }
  }
}

function contractPaid(state, contract) {
  state.contractsDone += 1;
  logLine(state.survey, state.stardate, `Contract complete: ${contract.text} — +${contract.reward} CR, +${contract.science} SCI.`, 'find');
  showBanner(state, 'CONTRACT COMPLETE', `${contract.text} · +${contract.reward} credits`);
  sound.coin();
  checkWin(state);
}

function checkWin(state) {
  if (state.screen === 'play' && chartedCount(state) === state.galaxy.systems.length && state.contractsDone >= 5) {
    state.screen = 'over';
    state.endKind = 'complete';
    sound.complete();
  }
}

function update(state, dt, controls, input) {
  state.t += dt;
  state.cam.t = state.t;
  stepGalaxy(state.galaxy, state.t);
  const { ship, galaxy, survey } = state;
  // Stardate ticks drive contract deadlines.
  state.stardate = state.t / STARDATE_SECONDS;
  if (Math.floor(state.stardate) > state.lastTick) {
    state.lastTick = Math.floor(state.stardate);
    const fell = expireBoard(state.board, state.stardate);
    if (fell > 0) logLine(survey, state.stardate, 'A contract deadline passed; the board strikes it off.', 'warn');
  }
  stepShip(ship, dt, controls);
  const hazard = hazardStep(ship, galaxy, dt);
  if (hazard === 'heat') {
    if (!state.heatLatch) { logLine(survey, state.stardate, 'Corona heat — hull cooking. Pull away from the star.', 'warn'); sound.hurt(); }
    state.heatLatch = true;
  } else if (hazard === 'rock') {
    logLine(survey, state.stardate, 'Rock strike — hull dented.', 'warn');
    sound.hurt();
  } else state.heatLatch = false;
  // Charting: entering a system's reach puts it on the chart.
  for (const system of galaxy.systems) {
    if (!system.charted && Math.hypot(ship.x - system.x, ship.y - system.y) < 700) {
      system.charted = true;
      logLine(survey, state.stardate, `Entered ${system.name} — system charted (${chartedCount(state)}/${galaxy.systems.length}).`, 'find');
      sound.chart();
      const done = applyEvent(state.board, { type: 'chart', totalCharted: chartedCount(state) }, ship, state.stardate);
      for (const c of done) contractPaid(state, c);
      checkWin(state);
    }
  }
  if (input.pressed('Space')) {
    if (fireScan(survey, ship)) sound.scan();
  }
  // Docking at the station on an E press inside its berth.
  const nearStation = Math.hypot(ship.x - galaxy.station.x, ship.y - galaxy.station.y) < 120;
  if (nearStation && input.pressed('KeyE') && !state.dockLatch) {
    state.dockLatch = true;
    const { sold, fuelBought, hullBought } = dockAtStation(ship);
    logLine(survey, state.stardate, `Docked at Meridian Station. Sold ${sold.ore} ore + ${sold.data} data (+${sold.earned} CR); fuel +${Math.floor(fuelBought)}, hull +${Math.floor(hullBought)}.`, 'note');
    refreshBoard(state.board, state.seed, galaxy, state.stardate);
    showBanner(state, 'MERIDIAN STATION', 'Ore and data sold, tanks and hull seen to, fresh contracts posted.');
    sound.dock();
  }
  if (!nearStation) state.dockLatch = false;
  const events = stepSurvey(survey, ship, galaxy, dt, controls.work && !nearStation);
  for (const event of events) routeEvent(state, event);
  // Camera and nav.
  state.cam.x = ship.x - VIEW.width / 2 / state.cam.zoom;
  state.cam.y = ship.y - VIEW.height / 2 / state.cam.zoom;
  if (state.navBody) {
    state.nav = { x: state.navBody.x, y: state.navBody.y };
  }
  // Contextual hint.
  const target = workTarget(ship, galaxy);
  if (nearStation) state.hint = 'E — dock at Meridian Station (sell, refuel, repair, new contracts)';
  else if (target && target.mode === 'survey') state.hint = `Hold E — survey ${target.planet.name}`;
  else if (target && target.mode === 'scoop') state.hint = `Hold E — scoop fuel from ${target.planet.name}`;
  else if (target && target.mode === 'mine') state.hint = 'Hold E — cut ore';
  else if (ship.fuel < 20) state.hint = 'Fuel low — find a gas giant to scoop, or head home. SPACE scans, TAB charts.';
  else state.hint = 'W thrust · SPACE scan · E work · TAB chart · click a body for a nav target';
  if (ship.wrecked || ship.stranded) {
    state.screen = 'over';
    state.endKind = ship.wrecked ? 'wrecked' : 'stranded';
  }
}

/** A click sets a nav target on the nearest body within reach of the click. */
function pickNav(state, input) {
  const { cam } = state;
  const wx = cam.x + input.mouse.x / cam.zoom;
  const wy = cam.y + input.mouse.y / cam.zoom;
  let best = null;
  let bestD = 300;
  const consider = (body) => {
    const d = Math.hypot(body.x - wx, body.y - wy);
    if (d < bestD) { bestD = d; best = body; }
  };
  for (const planet of allPlanets(state.galaxy)) consider(planet);
  for (const system of state.galaxy.systems) consider(system);
  consider(state.galaxy.station);
  state.navBody = best;
  state.nav = best ? { x: best.x, y: best.y } : null;
}

let state = newGame(Number(params.get('seed') || 1123));
const input = makeInput(canvas);
const shotName = params.get('shot');
if (shotName) {
  state = stageShot(shotName, Number(params.get('seed') || 7));
  drawFrame(state);
} else {
  requestAnimationFrame(frame);
}

function drawFrame(s) {
  if (s.screen === 'chart') drawChart(ctx, s);
  else if (s.screen === 'title' || s.screen === 'over') drawScreen(ctx, s);
  else drawPlay(ctx, s);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.screen === 'title') {
    state.t += dt;
    state.cam.t = state.t;
    stepGalaxy(state.galaxy, state.t);
    state.cam.x = state.ship.x - VIEW.width / 2 / state.cam.zoom;
    state.cam.y = state.ship.y - VIEW.height / 2 / state.cam.zoom;
    if (input.pressed('Enter') || input.mouse.clicked) {
      state.screen = 'play';
      sound.unlock();
    }
  } else if (state.screen === 'chart') {
    if (input.pressed('Tab') || input.pressed('KeyM') || input.pressed('Escape')) state.screen = 'play';
  } else if (state.screen === 'over') {
    if (input.pressed('KeyR')) state = newGame((Math.random() * 1e9) | 0);
  } else {
    if (input.pressed('Tab') || input.pressed('KeyM')) state.screen = 'chart';
    else {
      if (input.mouse.clicked) pickNav(state, input);
      if (input.pressed('KeyR')) state = newGame((Math.random() * 1e9) | 0);
      else update(state, dt, input.controls(), input);
    }
  }
  drawFrame(state);
  input.endFrame();
  requestAnimationFrame(frame);
}
