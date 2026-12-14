// Builds public/puzzles.json, the offline puzzle pack.
//
// Usage:
//   zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-puzzles.mjs
//   node scripts/build-puzzles.mjs --seed      (small built-in fallback pack)
//
// The Lichess puzzle database is released under CC0 (public domain):
// https://database.lichess.org/#puzzles
// Columns: PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags
//
// We keep a balanced sample: for every (training theme, 200-point rating band)
// we keep up to PER_BUCKET well-rated, popular puzzles.

import { createInterface } from 'node:readline';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { SEED_PUZZLES } from './seed-puzzles.mjs';

export const TRAINING_THEMES = [
  'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece',
  'trappedPiece', 'attraction', 'deflection', 'decoy', 'clearance', 'interference',
  'xRayAttack', 'zugzwang', 'intermezzo', 'quietMove', 'sacrifice', 'defensiveMove',
  'capturingDefender', 'exposedKing', 'kingsideAttack', 'queensideAttack',
  'backRankMate', 'smotheredMate', 'mateIn1', 'mateIn2', 'mateIn3', 'mate',
  'promotion', 'advancedPawn', 'endgame', 'rookEndgame', 'pawnEndgame',
  'bishopEndgame', 'knightEndgame', 'queenEndgame', 'opening', 'middlegame',
  'equality', 'advantage', 'crushing',
];

const PER_BUCKET = Number(process.env.PER_BUCKET || 30);
const MIN_RATING = 500;
const MAX_RATING = 2700;
const OUT = join(process.cwd(), 'public', 'puzzles.json');

export function parseLine(line) {
  const c = line.split(',');
  if (c.length < 8 || c[0] === 'PuzzleId') return null;
  return {
    id: c[0],
    fen: c[1],
    moves: c[2],
    rating: Number(c[3]),
    rd: Number(c[4]),
    popularity: Number(c[5]),
    plays: Number(c[6]),
    themes: c[7].split(' ').filter(Boolean),
  };
}

export function isGood(p) {
  return (
    !!p &&
    p.rating >= MIN_RATING &&
    p.rating <= MAX_RATING &&
    p.rd <= 90 &&
    p.popularity >= 85 &&
    p.plays >= 300 &&
    p.moves.split(' ').length <= 10
  );
}

export function makeSampler(perBucket = PER_BUCKET) {
  const counts = new Map();
  const out = [];
  return {
    offer(p) {
      if (!isGood(p)) return false;
      const band = Math.floor(p.rating / 200);
      const buckets = p.themes.filter((t) => TRAINING_THEMES.includes(t)).map((t) => `${t}:${band}`);
      if (!buckets.some((b) => (counts.get(b) || 0) < perBucket)) return false;
      for (const b of buckets) counts.set(b, (counts.get(b) || 0) + 1);
      out.push([p.id, p.fen, p.moves, p.rating, p.themes.join(' ')]);
      return true;
    },
    result: () => out,
  };
}

function write(source, puzzles) {
  mkdirSync(join(process.cwd(), 'public'), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ source, built: new Date().toISOString().slice(0, 10), puzzles }));
  console.log(`Wrote ${puzzles.length} puzzles (${source}) to ${OUT}`);
}

async function main() {
  if (process.argv.includes('--seed')) {
    write('seed', SEED_PUZZLES);
    return;
  }
  const sampler = makeSampler();
  let n = 0;
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    n++;
    sampler.offer(parseLine(line));
  }
  const puzzles = sampler.result();
  console.log(`Scanned ${n} lines`);
  if (puzzles.length < 500) {
    console.warn('Too few puzzles parsed; falling back to the seed pack.');
    write('seed', SEED_PUZZLES);
    return;
  }
  write('lichess', puzzles);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
