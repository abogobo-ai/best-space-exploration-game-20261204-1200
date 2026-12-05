// contracts.js — the Meridian Station noticeboard. A contract turns plain
// wandering into a plan: chart so many systems, survey so many worlds of a
// kind, bring home artifacts, reach the far rim — each with a deadline in
// stardates and a purse in credits and science. Expired contracts are struck
// off; finished ones pay out and are replaced, so there is always a next
// move worth weighing against the fuel gauge.

import { TRAITS } from './galaxy.js';
import { makeRng } from './random.js';

let serial = 0;

function baseContract(rng, galaxy) {
  const kind = rng.pick(['chart', 'survey', 'artifacts', 'rim', 'data']);
  const deadline = rng.int(26, 44); // stardates from the moment it is posted
  if (kind === 'chart') {
    const n = rng.int(2, 4);
    return { kind, goal: n, text: `Chart ${n} uncharted systems`, reward: 26 + n * 9, science: 3, deadline };
  }
  if (kind === 'survey') {
    const trait = rng.pick(Object.keys(TRAITS));
    const n = rng.int(2, 3);
    return { kind, trait, goal: n, text: `Survey ${n} ${TRAITS[trait].label.toLowerCase()}s`, reward: 30 + n * 10, science: 5, deadline };
  }
  if (kind === 'artifacts') {
    const n = rng.int(1, 2);
    return { kind, goal: n, text: `Recover ${n} artifact${n > 1 ? 's' : ''} from ruins`, reward: 44 + n * 16, science: 6, deadline };
  }
  if (kind === 'rim') {
    const reach = Math.floor(galaxy.systems.length * 0.62);
    return { kind, goal: reach, text: `Push outward: chart ${reach} systems in all`, reward: 55, science: 8, deadline };
  }
  const n = rng.int(4, 7);
  return { kind: 'data', goal: n, text: `Bring home ${n} units of survey data`, reward: 20 + n * 5, science: 2, deadline };
}

/** A fresh board of three contracts, none of them impossible in this sector. */
export function makeBoard(seed, galaxy) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const board = [];
  const seen = new Set();
  let guard = 0;
  while (board.length < 3 && guard < 60) {
    guard += 1;
    const c = baseContract(rng, galaxy);
    const key = c.kind + (c.trait || '');
    if (seen.has(key)) continue;
    seen.add(key);
    serial += 1;
    board.push({ ...c, id: serial, progress: 0, postedAt: 0, done: false, failed: false });
  }
  return board;
}

/**
 * Score one event against the board. `event` is one of
 * {type:'chart'|'survey'|'artifact'|'data', trait?, totalCharted?}; returns
 * the contracts this event completed, already paid into `ship`.
 */
export function applyEvent(board, event, ship, stardate) {
  const finished = [];
  for (const c of board) {
    if (c.done || c.failed) continue;
    if (event.type === 'chart' && (c.kind === 'chart' || c.kind === 'rim')) {
      c.progress = c.kind === 'rim' ? event.totalCharted : c.progress + 1;
    } else if (event.type === 'survey' && c.kind === 'survey' && c.trait === event.trait) {
      c.progress += 1;
    } else if (event.type === 'artifact' && c.kind === 'artifacts') {
      c.progress += 1;
    } else if (event.type === 'data' && c.kind === 'data') {
      // Count only data earned since this contract was posted: the caller
      // passes the gain of the survey that raised the event.
      c.progress += event.amount || 0;
    }
    if (c.progress >= c.goal) {
      c.done = true;
      ship.credits += c.reward;
      ship.science += c.science;
      finished.push(c);
    }
  }
  return finished;
}

/** Strike off contracts whose deadline has passed; returns how many fell. */
export function expireBoard(board, stardate) {
  let fell = 0;
  for (const c of board) {
    if (!c.done && !c.failed && stardate - c.postedAt > c.deadline) {
      c.failed = true;
      fell += 1;
    }
  }
  return fell;
}

/** Replace finished or failed contracts with fresh ones, posted now. */
export function refreshBoard(board, seed, galaxy, stardate) {
  const rng = makeRng((seed ^ 0x51ab) + Math.floor(stardate) * 131);
  for (let i = 0; i < board.length; i += 1) {
    if (board[i].done || board[i].failed) {
      serial += 1;
      board[i] = { ...baseContract(rng, galaxy), id: serial, progress: 0, postedAt: stardate, done: false, failed: false };
    }
  }
  return board;
}
