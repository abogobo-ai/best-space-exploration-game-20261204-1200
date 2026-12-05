// ship.js — the Meridian Skiff: a small survey ship with real drift. Thrust
// pushes it, nothing slows it but its own brake, and every burn is paid out
// of the fuel gauge — so a route is a decision, not a formality. This file
// owns the ship's motion and everything it carries: fuel, hull, credits,
// ore, data and science.

import { SHIP, WORLD } from './config.js';

export function makeShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: SHIP.maxFuel,
    maxFuel: SHIP.maxFuel,
    hull: 100,
    maxHull: 100,
    credits: SHIP.startCredits,
    ore: 0,
    data: 0,
    dataCarriedTotal: 0, // every unit of data ever earned; contracts count this
    science: 0,
    artifacts: 0,
    rockCooldown: 0, // brief grace after a rock strike, so one rock is one dent
    thrusting: false,
    braking: false,
    stranded: false,
    wrecked: false,
  };
}

/**
 * Fly the ship for dt seconds under the given controls
 * ({turn: -1|0|1, thrust: bool, brake: bool}). Returns the fuel spent so the
 * caller can hum the engine at the right pitch.
 */
export function stepShip(ship, dt, controls) {
  ship.angle += controls.turn * SHIP.turnRate * dt;
  ship.thrusting = false;
  let spent = 0;
  if (controls.thrust && ship.fuel > 0) {
    const burn = Math.min(ship.fuel, SHIP.thrustBurn * dt);
    spent = burn;
    ship.fuel -= burn;
    const power = SHIP.thrust * (burn / (SHIP.thrustBurn * dt) || 0);
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.thrusting = spent > 0;
  }
  ship.braking = Boolean(controls.brake);
  if (ship.braking) {
    const damp = Math.max(0, 1 - SHIP.brakeDamp * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return spent;
}

/** Speed in units per second — the number the drift readout shows. */
export function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/**
 * Heat and collision upkeep against the galaxy: skimming a star's corona
 * cooks the hull, and meeting a rock at speed dents it. Returns a short
 * event string ('heat' | 'rock' | null) so the caller can log and sound it.
 */
export function hazardStep(ship, galaxy, dt) {
  let event = null;
  if (ship.rockCooldown > 0) ship.rockCooldown -= dt;
  for (const system of galaxy.systems) {
    const d = Math.hypot(ship.x - system.x, ship.y - system.y);
    const reach = system.radius + 64;
    if (d < reach) {
      ship.hull -= WORLD.starDanger * dt * (1 - Math.max(0, d - system.radius) / 64);
      event = 'heat';
    }
  }
  for (const field of galaxy.fields) {
    const d = Math.hypot(ship.x - field.x, ship.y - field.y);
    if (d < field.radius) {
      for (const rock of field.rocks) {
        const rx = field.x + rock.dx * field.radius;
        const ry = field.y + rock.dy * field.radius;
        if (Math.hypot(ship.x - rx, ship.y - ry) < rock.r + SHIP.radius - 4 && speedOf(ship) > 55 && ship.rockCooldown <= 0) {
          ship.hull -= WORLD.asteroidDamage;
          ship.rockCooldown = 0.9;
          const push = 60;
          const a = Math.atan2(ship.y - ry, ship.x - rx);
          ship.vx = Math.cos(a) * push;
          ship.vy = Math.sin(a) * push;
          event = 'rock';
        }
      }
    }
  }
  if (ship.hull <= 0) {
    ship.hull = 0;
    ship.wrecked = true;
  }
  if (ship.fuel <= 0 && speedOf(ship) < 4) ship.stranded = true;
  return event;
}

/** Dock at the station: sell ore and data, then refuel and repair as far as credits reach. */
export function dockAtStation(ship) {
  const sold = { ore: ship.ore, data: ship.data, earned: 0 };
  sold.earned = ship.ore * WORLD.orePrice + ship.data * WORLD.dataPrice;
  ship.credits += sold.earned;
  ship.ore = 0;
  ship.data = 0;
  const fuelWanted = ship.maxFuel - ship.fuel;
  const fuelBought = Math.min(fuelWanted, ship.credits / WORLD.refuelPrice);
  ship.fuel += fuelBought;
  ship.credits -= fuelBought * WORLD.refuelPrice;
  const hullWanted = ship.maxHull - ship.hull;
  const hullBought = Math.min(hullWanted, ship.credits / WORLD.repairPrice);
  ship.hull += hullBought;
  ship.credits -= hullBought * WORLD.repairPrice;
  ship.stranded = false;
  return { sold, fuelBought, hullBought };
}
