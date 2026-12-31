// Pebble & Button Curling, handed in.
//
// The game itself is the static game/ folder beside this file (plain files a
// desktop browser loads offline, no build step and no network). This program
// copies game/ and screenshots/ into the output directory and writes the
// dossier the judge reads, using the vendored make.fun library. Before it
// writes anything it walks the entry the way the gate will: every file
// counted and measured, every screenshot's header read for its real pixel
// size, and any problem printed in plain words — because the grader keeps a
// run's output from the entrant, a local run is where a refusal is read.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer holds an entry to (the kit's reference gate values).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const problems: string[] = [];

// ---- the pre-flight walk: what the gate will measure, measured here first ----

function walk(dir: string, shown: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const rel = shown === '' ? entry.name : `${shown}/${entry.name}`;
    if (Buffer.byteLength(rel) > (caps.game_path_max_bytes ?? 1000)) {
      problems.push(`game/${rel}: path is ${Buffer.byteLength(rel)} bytes, over the 1,000-byte cap`);
    }
    if (entry.isSymbolicLink()) {
      problems.push(`game/${rel}: a symbolic link — game/ holds plain files and directories only`);
      files += 1;
    } else if (entry.isDirectory()) {
      files += 1;
      const inner = walk(path, rel);
      files += inner.files;
      bytes += inner.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(path).size;
    }
  }
  return { files, bytes };
}

// A PNG or JPEG's pixel size from its own header bytes, or null when the
// file is neither. The gate reads the same headers; so does this.
function imageSize(path: string): { w: number; h: number } | null {
  const data = readFileSync(path);
  if (data.length >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i] !== 0xff) return null;
      const marker = data[i + 1]!;
      const length = data.readUInt16BE(i + 2);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { w: data.readUInt16BE(i + 7), h: data.readUInt16BE(i + 5) };
      }
      i += 2 + length;
    }
  }
  return null;
}

const gameDir = join(here, 'game');
if (!existsSync(join(gameDir, 'index.html'))) {
  problems.push('game/index.html is missing — the page a browser opens');
} else {
  const indexBytes = statSync(join(gameDir, 'index.html')).size;
  if (indexBytes > 1048576) problems.push(`game/index.html is ${indexBytes} bytes, over the 1 MiB cap`);
  const total = walk(gameDir, '');
  if (total.files > (caps.game_max_files ?? 993)) problems.push(`game/ holds ${total.files} entries, over the 993 cap`);
  if (total.bytes > (caps.game_max_bytes ?? 50331648)) problems.push(`game/ comes to ${total.bytes} bytes, over the 48 MiB cap`);
}

const shotsDir = join(here, 'screenshots');
const shotNames = existsSync(shotsDir)
  ? readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort()
  : [];
if (shotNames.length < 3 || shotNames.length > 4) {
  problems.push(`screenshots/ holds ${shotNames.length} images — the gate wants 3 or 4`);
}
for (const name of shotNames) {
  const path = join(shotsDir, name);
  const bytes = statSync(path).size;
  if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
  const size = imageSize(path);
  if (!size) {
    problems.push(`screenshots/${name} is neither a whole PNG nor a whole JPEG`);
  } else {
    const long = Math.max(size.w, size.h);
    const short = Math.min(size.w, size.h);
    if (long > 1280) problems.push(`screenshots/${name} is ${size.w}x${size.h} — long side over 1280`);
    if (short < 480) problems.push(`screenshots/${name} is ${size.w}x${size.h} — short side under 480`);
  }
}

if (problems.length > 0) {
  console.error(`main.ts: this entry would be refused (${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(gameDir, join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(shotsDir)) cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`main.ts: handed in game/ and ${shotNames.length} screenshots; dossier.json written to ${out}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
