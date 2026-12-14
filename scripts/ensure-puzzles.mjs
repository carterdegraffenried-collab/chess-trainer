// Makes sure public/puzzles.json exists. CI builds the full Lichess pack before
// this runs; locally we fall back to the small seed pack.
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
if (!existsSync('public/puzzles.json')) {
  execFileSync(process.execPath, ['scripts/build-puzzles.mjs', '--seed'], { stdio: 'inherit' });
}
