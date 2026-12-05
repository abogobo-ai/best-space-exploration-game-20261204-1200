// Starward Survey — the hand-in program (Node 22, standard library only).
// The game itself is this directory's game/ folder: plain static files a
// desktop browser opens offline. This program hands it in: it copies game/
// and screenshots/ from beside this file to /output and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts, the
// summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps, as the kit states them: the dossier text is capped
// at 160 KiB, screenshots at 4 files of 256 KiB, game/ at 993 entries and
// 48 MiB with no path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(ownCapReport(out));
  process.exitCode = 1;
}

/** A plain-language sweep of the caps buildDossier enforces, for local runs. */
function ownCapReport(dir: string): string {
  const lines: string[] = [];
  const walk = (base: string, rel: string, acc: { entries: number; bytes: number }) => {
    for (const entry of readdirSync(join(base, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      acc.entries += 1;
      if (Buffer.byteLength(path) > 1000) lines.push(`  game/${path}: path over 1,000 bytes`);
      const full = join(base, path);
      if (entry.isDirectory()) walk(base, path, acc);
      else if (entry.isFile()) acc.bytes += lstatSync(full).size;
      else lines.push(`  game/${path}: not a plain file or directory`);
    }
  };
  const acc = { entries: 0, bytes: 0 };
  walk(join(dir, 'game'), '', acc);
  if (acc.entries > 993) lines.push(`  game/: ${acc.entries} entries (max 993)`);
  if (acc.bytes > 50331648) lines.push(`  game/: ${acc.bytes} bytes (max 50,331,648)`);
  if (!existsSync(join(dir, 'game', 'index.html'))) lines.push('  game/index.html: missing (the page a browser opens)');
  const shots = readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.'));
  if (shots.length > 4) lines.push(`  screenshots/: ${shots.length} files (max 4)`);
  for (const name of shots) {
    const size = lstatSync(join(dir, 'screenshots', name)).size;
    if (size > 262144) lines.push(`  screenshots/${name}: ${size} bytes (max 262,144)`);
  }
  return lines.length > 0 ? lines.join('\n') : '  (no cap this sweep measures is over)';
}
