// render.js — everything the player sees, drawn on one canvas. Planets are
// painted from their trait (banded giants, cratered rock, shining ice), the
// ship is one clear silhouette with a live engine flare, and the ship's
// computer frames it all: gauges up top, the contract board and the
// discovery log down the right side, the sector chart on its own screen.
// Nothing here decides anything; it only shows the state it is handed.

import { COLOURS, SCAN, VIEW } from './config.js';
import { TRAITS } from './galaxy.js';
import { hashSeed } from './random.js';
import { speedOf } from './ship.js';

const FONT = 'ui-monospace, Menlo, Consolas, monospace';

function hash01(n) {
  let h = Math.imul(n ^ 0x9e3779b9, 2654435761) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Deterministic starfield: stars live in world cells, so the sky is the same sky on every visit. */
function drawStarfield(c, cam) {
  const cell = 260;
  const x0 = Math.floor(cam.x / cell) - 1;
  const y0 = Math.floor(cam.y / cell) - 1;
  const x1 = Math.floor((cam.x + VIEW.width / cam.zoom) / cell) + 1;
  const y1 = Math.floor((cam.y + VIEW.height / cam.zoom) / cell) + 1;
  for (let gx = x0; gx <= x1; gx += 1) {
    for (let gy = y0; gy <= y1; gy += 1) {
      const seedBase = (gx * 73856093) ^ (gy * 19349663);
      for (let i = 0; i < 4; i += 1) {
        const sx = gx * cell + hash01(seedBase + i * 77) * cell;
        const sy = gy * cell + hash01(seedBase + i * 131 + 7) * cell;
        const depth = 0.35 + hash01(seedBase + i * 31) * 0.65;
        const px = (sx - cam.x * depth) * cam.zoom;
        const py = (sy - cam.y * depth) * cam.zoom;
        if (px < -4 || py < -4 || px > VIEW.width + 4 || py > VIEW.height + 4) continue;
        const tw = 0.55 + 0.45 * Math.sin(cam.t * (1 + depth) + seedBase % 9);
        c.globalAlpha = (0.25 + depth * 0.6) * tw;
        c.fillStyle = hash01(seedBase + i * 17) > 0.85 ? '#bcd9ff' : '#e8f1fa';
        const r = depth * 1.5 * cam.zoom;
        c.fillRect(px, py, r, r);
      }
    }
  }
  c.globalAlpha = 1;
}

/** Soft nebula wash, a few huge radial gradients pinned to the sector. */
function drawNebula(c, cam, galaxy) {
  const blobs = [
    [0.22, 0.3, '#1c2f5e'], [0.68, 0.62, '#3a1f52'], [0.45, 0.85, '#0f3a44'], [0.85, 0.15, '#40233a'],
  ];
  for (const [fx, fy, colour] of blobs) {
    const wx = fx * 9200;
    const wy = fy * 6400;
    const px = (wx - cam.x) * cam.zoom;
    const py = (wy - cam.y) * cam.zoom;
    const r = 1500 * cam.zoom;
    const g = c.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, colour + '55');
    g.addColorStop(1, colour + '00');
    c.fillStyle = g;
    c.fillRect(px - r, py - r, r * 2, r * 2);
  }
}

function toScreen(cam, x, y) {
  return [(x - cam.x) * cam.zoom, (y - cam.y) * cam.zoom];
}

/** One planet, painted from its trait. Deterministic detail from its id. */
export function drawPlanet(c, cam, planet, t) {
  const [px, py] = toScreen(cam, planet.x, planet.y);
  const r = planet.radius * cam.zoom;
  if (px < -r * 3 || py < -r * 3 || px > VIEW.width + r * 3 || py > VIEW.height + r * 3) return;
  const trait = TRAITS[planet.trait];
  const seed = hashSeed(planet.id);
  c.save();
  c.translate(px, py);
  if (planet.trait === 'ringed') {
    c.save();
    c.rotate(-0.42);
    c.strokeStyle = 'rgba(190, 215, 240, 0.5)';
    c.lineWidth = r * 0.16;
    c.beginPath();
    c.ellipse(0, 0, r * 1.9, r * 0.52, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  const g = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.15, 0, 0, r * 1.05);
  g.addColorStop(0, trait.colour);
  g.addColorStop(1, trait.deep);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.clip();
  if (planet.trait === 'giant' || planet.trait === 'ringed') {
    for (let i = 0; i < 6; i += 1) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(60,30,0,0.12)';
      c.fillRect(-r, -r + (i * 2 * r) / 6 + Math.sin(seed % 7 + i) * 2, 2 * r, r / 7);
    }
  } else if (planet.trait === 'ocean' || planet.trait === 'jungle' || planet.trait === 'swamp') {
    for (let i = 0; i < 7; i += 1) {
      const a = hash01(seed + i * 13) * Math.PI * 2;
      const d = hash01(seed + i * 29) * r * 0.62;
      c.fillStyle = 'rgba(255,255,255,0.13)';
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * (0.16 + hash01(seed + i) * 0.2), r * 0.1, a, 0, Math.PI * 2);
      c.fill();
    }
  } else if (planet.trait === 'volcanic') {
    c.strokeStyle = 'rgba(255,140,60,0.75)';
    c.lineWidth = Math.max(1, r * 0.045);
    for (let i = 0; i < 5; i += 1) {
      const a = hash01(seed + i * 41) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      c.lineTo(Math.cos(a + 0.5) * r * 0.85, Math.sin(a + 0.5) * r * 0.85);
      c.stroke();
    }
  } else if (planet.trait === 'crystal') {
    c.strokeStyle = 'rgba(240,220,255,0.5)';
    c.lineWidth = 1;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + (seed % 3);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
    }
    c.shadowColor = '#c39bf0';
    c.shadowBlur = 18;
  } else {
    for (let i = 0; i < 6; i += 1) {
      const a = hash01(seed + i * 53) * Math.PI * 2;
      const d = hash01(seed + i * 7) * r * 0.6;
      c.fillStyle = 'rgba(0,0,0,0.16)';
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.08 + hash01(seed + i * 3) * 0.12), 0, Math.PI * 2);
      c.fill();
    }
    if (planet.trait === 'ice') {
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.ellipse(0, -r * 0.78, r * 0.5, r * 0.2, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
  // Survey ring: a surveyed world wears a thin green circle, a scanned one a dashed amber one.
  if (planet.surveyed) {
    c.strokeStyle = 'rgba(110, 231, 200, 0.65)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(px, py, r + 6, 0, Math.PI * 2);
    c.stroke();
  } else if (planet.scanned) {
    c.strokeStyle = 'rgba(255, 180, 84, 0.55)';
    c.setLineDash([4, 5]);
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(px, py, r + 6, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  label(c, px, py + r + 16, planet.scanned ? `${planet.name} · ${TRAITS[planet.trait].label}` : 'Unscanned body', planet.scanned ? COLOURS.ink : COLOURS.dim, 11);
}

function label(c, x, y, text, colour, size = 12, align = 'center') {
  c.font = `${size}px ${FONT}`;
  c.textAlign = align;
  c.fillStyle = 'rgba(3,6,12,0.72)';
  const w = c.measureText(text).width;
  c.fillRect(x - (align === 'center' ? w / 2 : 0) - 4, y - size + 1, w + 8, size + 5);
  c.fillStyle = colour;
  c.fillText(text, x, y + 2);
}

function drawStar(c, cam, system, t) {
  const [px, py] = toScreen(cam, system.x, system.y);
  const r = system.radius * cam.zoom;
  const pulse = 1 + Math.sin(t * 1.7 + system.id) * 0.05;
  const g = c.createRadialGradient(px, py, 0, px, py, r * 3.4 * pulse);
  g.addColorStop(0, 'rgba(255,240,200,0.5)');
  g.addColorStop(0.35, system.hue + '44');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(px - r * 3.4, py - r * 3.4, r * 6.8, r * 6.8);
  c.fillStyle = system.hue;
  c.beginPath();
  c.arc(px, py, r * pulse, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff7e0';
  c.beginPath();
  c.arc(px, py, r * 0.55 * pulse, 0, Math.PI * 2);
  c.fill();
  label(c, px, py - r - 12, system.charted ? system.name.toUpperCase() : 'UNCHARTED SYSTEM', system.charted ? COLOURS.ink : COLOURS.dim, 11);
}

function drawStation(c, cam, station, t) {
  const [px, py] = toScreen(cam, station.x, station.y);
  c.save();
  c.translate(px, py);
  c.rotate(t * 0.12);
  c.strokeStyle = '#9fd8c9';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 20, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 3; i += 1) {
    c.rotate((Math.PI * 2) / 3);
    c.strokeRect(14, -3, 16, 6);
  }
  c.restore();
  c.fillStyle = COLOURS.accent;
  c.beginPath();
  c.arc(px, py, 4, 0, Math.PI * 2);
  c.fill();
  label(c, px, py + 40, 'MERIDIAN STATION — dock: E', COLOURS.accent, 11);
}

function drawShip(c, cam, ship, t) {
  const [px, py] = toScreen(cam, ship.x, ship.y);
  c.save();
  c.translate(px, py);
  c.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(t * 41) * 4;
    const g = c.createLinearGradient(-12, 0, -12 - flick, 0);
    g.addColorStop(0, 'rgba(255,190,90,0.95)');
    g.addColorStop(1, 'rgba(255,90,40,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-11, -4.5);
    c.lineTo(-12 - flick, 0);
    c.lineTo(-11, 4.5);
    c.closePath();
    c.fill();
  }
  // The Skiff: a long dart with swept wings — one silhouette, known at a glance.
  c.fillStyle = '#dfe9f2';
  c.beginPath();
  c.moveTo(17, 0);
  c.lineTo(4, -5);
  c.lineTo(-8, -13);
  c.lineTo(-11, -4);
  c.lineTo(-13, 0);
  c.lineTo(-11, 4);
  c.lineTo(-8, 13);
  c.lineTo(4, 5);
  c.closePath();
  c.fill();
  c.fillStyle = '#3f8fe0';
  c.beginPath();
  c.arc(6, 0, 3.4, 0, Math.PI * 2);
  c.fill();
  c.restore();
  // Drift trail: a fading ribbon of where the ship has just been.
  c.strokeStyle = 'rgba(140,190,230,0.25)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(px, py);
  c.lineTo(px - ship.vx * 0.55 * cam.zoom, py - ship.vy * 0.55 * cam.zoom);
  c.stroke();
}

function bar(c, x, y, w, h, frac, colour) {
  c.fillStyle = 'rgba(255,255,255,0.10)';
  c.fillRect(x, y, w, h);
  c.fillStyle = colour;
  c.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

function panel(c, x, y, w, h) {
  c.fillStyle = COLOURS.panel;
  c.fillRect(x, y, w, h);
  c.strokeStyle = COLOURS.panelEdge;
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function drawHud(c, state) {
  const { ship, galaxy, board, survey, stardate } = state;
  panel(c, 10, 10, 660, 44);
  c.font = `12px ${FONT}`;
  c.textAlign = 'left';
  c.fillStyle = COLOURS.dim;
  c.fillText('FUEL', 20, 28);
  bar(c, 56, 19, 120, 9, ship.fuel / ship.maxFuel, ship.fuel < 22 ? COLOURS.bad : COLOURS.accent);
  c.fillStyle = COLOURS.dim;
  c.fillText('HULL', 192, 28);
  bar(c, 228, 19, 100, 9, ship.hull / ship.maxHull, ship.hull < 30 ? COLOURS.bad : '#8fd06e');
  c.fillStyle = COLOURS.ink;
  c.fillText(`CR ${Math.floor(ship.credits)}`, 348, 28);
  c.fillStyle = COLOURS.gold;
  c.fillText(`ORE ${Math.floor(ship.ore)}`, 412, 28);
  c.fillStyle = '#9fd0ff';
  c.fillText(`DATA ${Math.floor(ship.data)}`, 472, 28);
  c.fillStyle = '#d9b8ff';
  c.fillText(`SCI ${ship.science}`, 540, 28);
  c.fillStyle = COLOURS.dim;
  c.font = `11px ${FONT}`;
  const charted = galaxy.systems.filter((s) => s.charted).length;
  c.fillText(`STARDATE ${Math.floor(stardate)} · CHARTED ${charted}/${galaxy.systems.length} · VEL ${Math.round(speedOf(ship))}`, 20, 46);
  // Right column: contracts, then the discovery log.
  panel(c, 928, 10, 342, 128);
  c.fillStyle = COLOURS.accent;
  c.font = `12px ${FONT}`;
  c.fillText('CONTRACTS — MERIDIAN BOARD', 940, 30);
  c.font = `11px ${FONT}`;
  let y = 50;
  let active = 0;
  for (const con of board) {
    if (con.done) continue;
    active += 1;
    const left = con.deadline - (Math.floor(stardate) - con.postedAt);
    c.fillStyle = con.failed ? COLOURS.bad : COLOURS.ink;
    const text = con.failed ? `✗ STRUCK OFF — ${con.text}` : `• ${con.text}  ${Math.min(con.progress, con.goal)}/${con.goal}  (+${con.reward} CR, ${left}d left)`;
    c.fillText(text.slice(0, 48), 940, y);
    y += 17;
  }
  if (active === 0) {
    c.fillStyle = COLOURS.dim;
    c.fillText('Board clear — dock for fresh contracts.', 940, y);
  }
  panel(c, 928, 148, 342, 420);
  c.fillStyle = COLOURS.accent;
  c.font = `12px ${FONT}`;
  c.fillText('SURVEY LOG', 940, 168);
  c.font = `11px ${FONT}`;
  y = 188;
  const lines = survey.log.slice(-16);
  for (const entry of lines) {
    c.fillStyle = entry.kind === 'find' ? COLOURS.gold : entry.kind === 'warn' ? COLOURS.warn : COLOURS.ink;
  const wrapped = wrap(entry.text, 42);
    c.fillText(`[${entry.stardate}] ${wrapped[0]}`, 940, y);
    y += 14;
    for (let i = 1; i < wrapped.length && y < 556; i += 1) {
      c.fillText(`      ${wrapped[i]}`, 940, y);
      y += 14;
    }
    if (y > 556) break;
  }
  // Bottom hint: what the ship can do right here, right now.
  c.font = `12px ${FONT}`;
  c.textAlign = 'center';
  c.fillStyle = 'rgba(3,6,12,0.72)';
  const hint = state.hint || '';
  if (hint) {
    const w = c.measureText(hint).width;
    c.fillRect(VIEW.width / 2 - w / 2 - 10, VIEW.height - 36, w + 20, 22);
    c.fillStyle = COLOURS.ink;
    c.fillText(hint, VIEW.width / 2, VIEW.height - 21);
  }
}

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width && line) {
      lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function drawBanner(c, state) {
  if (!state.banner || state.t > state.banner.until) return;
  const { title, line } = state.banner;
  const alpha = Math.min(1, (state.banner.until - state.t) / 0.6, state.t / 0.4 + 0.4);
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  panel(c, VIEW.width / 2 - 330, 74, 660, 64);
  c.textAlign = 'center';
  c.fillStyle = COLOURS.gold;
  c.font = `bold 17px ${FONT}`;
  c.fillText(title, VIEW.width / 2, 100);
  c.fillStyle = COLOURS.ink;
  c.font = `12px ${FONT}`;
  const shown = line.length > 84 ? `${line.slice(0, line.lastIndexOf(' ', 84))}…` : line;
  c.fillText(shown, VIEW.width / 2, 122);
  c.restore();
}

/** The full flight view: world, ship, instruments. */
export function drawPlay(c, state) {
  const { galaxy, ship, survey, cam } = state;
  c.fillStyle = COLOURS.space;
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  drawNebula(c, cam, galaxy);
  drawStarfield(c, cam);
  for (const field of galaxy.fields) {
    const [fx, fy] = toScreen(cam, field.x, field.y);
    for (const rock of field.rocks) {
      const rx = fx + rock.dx * field.radius * cam.zoom;
      const ry = fy + rock.dy * field.radius * cam.zoom;
      c.fillStyle = field.rich ? '#a8875a' : '#6d6a63';
      c.beginPath();
      c.arc(rx, ry, Math.max(2, rock.r * cam.zoom), 0, Math.PI * 2);
      c.fill();
    }
    if (field.rich) label(c, fx, fy + field.radius * cam.zoom + 14, 'Rich rock field — hold E to mine', COLOURS.gold, 10);
  }
  for (const system of galaxy.systems) {
    drawStar(c, cam, system, state.t);
    for (const planet of system.planets) drawPlanet(c, cam, planet, state.t);
  }
  drawStation(c, cam, galaxy.station, state.t);
  if (state.nav) {
    const [nx, ny] = toScreen(cam, state.nav.x, state.nav.y);
    const [sx, sy] = toScreen(cam, ship.x, ship.y);
    c.strokeStyle = 'rgba(110,231,200,0.4)';
    c.setLineDash([6, 7]);
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(nx, ny);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = COLOURS.accent;
    c.strokeRect(nx - 9, ny - 9, 18, 18);
    const dist = Math.round(Math.hypot(state.nav.x - ship.x, state.nav.y - ship.y));
    label(c, nx, ny - 16, `NAV ${dist}`, COLOURS.accent, 11);
  }
  if (survey.pulse) {
    const [px, py] = toScreen(cam, survey.pulse.x, survey.pulse.y);
    c.strokeStyle = 'rgba(110,231,200,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(px, py, survey.pulse.r * cam.zoom, 0, Math.PI * 2);
    c.stroke();
  }
  drawShip(c, cam, ship, state.t);
  if (survey.work) {
    const target = survey.work.target;
    const body = target.planet || target.field;
    const [px, py] = toScreen(cam, body.x, body.y);
    c.strokeStyle = COLOURS.gold;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(px, py, (body.radius || 60) * cam.zoom + 14, -Math.PI / 2, -Math.PI / 2 + survey.work.progress * Math.PI * 2);
    c.stroke();
  }
  drawHud(c, state);
  drawBanner(c, state);
}

/** The sector chart: every system on one sheet, charted or not. */
export function drawChart(c, state) {
  const { galaxy, ship } = state;
  c.fillStyle = '#04060d';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  c.fillStyle = COLOURS.accent;
  c.font = `bold 20px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('SECTOR CHART — THE MERIDIAN REACH', VIEW.width / 2, 44);
  const ox = 90;
  const oy = 80;
  const scale = Math.min((VIEW.width - 2 * ox) / 9200, (VIEW.height - oy - 60) / 6400);
  c.strokeStyle = COLOURS.panelEdge;
  c.strokeRect(ox, oy, 9200 * scale, 6400 * scale);
  for (const system of galaxy.systems) {
    const x = ox + system.x * scale;
    const y = oy + system.y * scale;
    c.fillStyle = system.charted ? system.hue : '#54687e';
    c.beginPath();
    c.arc(x, y, system.charted ? 5 : 3.5, 0, Math.PI * 2);
    c.fill();
    c.font = `11px ${FONT}`;
    c.textAlign = 'center';
    c.fillStyle = system.charted ? COLOURS.ink : COLOURS.dim;
    const surveyed = system.planets.filter((p) => p.surveyed).length;
    c.fillText(system.charted ? `${system.name} (${surveyed}/${system.planets.length} surveyed)` : '?', x, y - 10);
  }
  if (state.nav) {
    c.strokeStyle = 'rgba(110,231,200,0.5)';
    c.setLineDash([5, 6]);
    c.beginPath();
    c.moveTo(ox + ship.x * scale, oy + ship.y * scale);
    c.lineTo(ox + state.nav.x * scale, oy + state.nav.y * scale);
    c.stroke();
    c.setLineDash([]);
  }
  const sx = ox + ship.x * scale;
  const sy = oy + ship.y * scale;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(sx + 8, sy);
  c.lineTo(sx - 6, sy - 5);
  c.lineTo(sx - 6, sy + 5);
  c.closePath();
  c.fill();
  c.font = `12px ${FONT}`;
  c.fillStyle = COLOURS.dim;
  c.fillText('TAB or M — back to flight · click a system in flight view to set a nav target', VIEW.width / 2, VIEW.height - 22);
}

/** Title and ending screens: the same sky, with the story told over it. */
export function drawScreen(c, state) {
  drawPlay(c, { ...state, banner: null });
  c.fillStyle = 'rgba(3, 5, 11, 0.62)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  c.textAlign = 'center';
  if (state.screen === 'title') {
    c.fillStyle = COLOURS.gold;
    c.font = `bold 54px ${FONT}`;
    c.fillText('STARWARD SURVEY', cx, 208);
    c.fillStyle = COLOURS.ink;
    c.font = `16px ${FONT}`;
    c.fillText('Chart the Meridian Reach. Fourteen systems, one small ship, a tank that never feels big enough.', cx, 244);
    c.font = `13px ${FONT}`;
    c.fillStyle = COLOURS.dim;
    const lines = [
      'W / ↑ thrust · A D / ← → turn · S / ↓ brake · SPACE scan · E work a body (survey, scoop, mine, dock)',
      'TAB sector chart · click a body to set a nav target · R restart with a new sky',
      '',
      'Burn fuel to fly. Scan to name what you find. Survey it to log it.',
      'Gas giants give fuel, rich rock gives ore, ruins give artifacts — and the board at Meridian Station pays for all of it.',
      'Complete the Grand Survey: chart every system and finish five contracts.',
    ];
    lines.forEach((line, i) => c.fillText(line, cx, 306 + i * 24));
    c.fillStyle = COLOURS.accent;
    c.font = `bold 16px ${FONT}`;
    c.fillText('CLICK OR PRESS ENTER TO LAUNCH', cx, 520);
    return;
  }
  const { ship, galaxy, survey } = state;
  const charted = galaxy.systems.filter((s) => s.charted).length;
  const won = state.endKind === 'complete';
  c.fillStyle = won ? COLOURS.accent : COLOURS.bad;
  c.font = `bold 40px ${FONT}`;
  c.fillText(won ? 'GRAND SURVEY COMPLETE' : state.endKind === 'wrecked' ? 'THE SKIFF IS LOST' : 'ADRIFT — OUT OF FUEL', cx, 190);
  c.fillStyle = COLOURS.ink;
  c.font = `14px ${FONT}`;
  const stats = [
    `Systems charted: ${charted} of ${galaxy.systems.length}`,
    `Discoveries logged: ${survey.discoveries}`,
    `Science earned: ${ship.science} · Artifacts recovered: ${ship.artifacts}`,
    `Credits in hand: ${Math.floor(ship.credits)} · Stardates flown: ${Math.floor(state.stardate)}`,
    '',
    won ? 'The Reach is on the chart now, and your name is on the chart.' : 'The Reach keeps its secrets a while longer.',
    'Press R to fly a new sky.',
  ];
  stats.forEach((line, i) => c.fillText(line, cx, 248 + i * 26));
}
