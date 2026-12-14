// Builds public/book.json: every opening position (named or on the way to one) from the Lichess
// chess-openings dataset (CC0, https://github.com/lichess-org/chess-openings).
// Usage: node scripts/build-book.mjs [dir-with-a..e.tsv]
// Without a directory it downloads the TSVs from GitHub.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';

export const bookKey = (fen) => fen.split(' ').slice(0, 3).join(' ');

async function loadTsv(name, dir) {
  if (dir) return readFileSync(join(dir, `${name}.tsv`), 'utf8');
  const r = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${name}.tsv`);
  if (!r.ok) throw new Error(`download ${name}.tsv: ${r.status}`);
  return r.text();
}

export function buildBook(tsvs) {
  // Pass 1: named positions (the end of each line in the dataset).
  const named = {};
  const lines = [];
  for (const tsv of tsvs) {
    for (const line of tsv.split('\n').slice(1)) {
      const [eco, name, pgn] = line.split('\t');
      if (!pgn) continue;
      const c = new Chess();
      const sans = pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/);
      const keys = [];
      let ok = true;
      for (const san of sans) {
        try {
          c.move(san);
        } catch {
          ok = false;
          break;
        }
        keys.push(bookKey(c.fen()));
      }
      if (!ok) continue;
      lines.push(keys);
      const key = keys[keys.length - 1];
      // Keep the most specific (longest) name for a position.
      if (!named[key] || named[key][1].length < name.length) named[key] = [eco, name, sans.length];
    }
  }
  // Pass 2: positions passed through on the way to a named one are theory too.
  // They take the name of the nearest named position before them on that line.
  const book = { ...named };
  for (const keys of lines) {
    let last = null;
    keys.forEach((k, i) => {
      if (named[k]) last = named[k];
      else if (!book[k] && last) book[k] = [last[0], last[1], i + 1];
    });
  }
  return book;
}

async function main() {
  const dir = process.argv[2];
  const tsvs = [];
  for (const n of ['a', 'b', 'c', 'd', 'e']) tsvs.push(await loadTsv(n, dir));
  const book = buildBook(tsvs);
  mkdirSync('public', { recursive: true });
  writeFileSync('public/book.json', JSON.stringify(book));
  console.log(`Wrote ${Object.keys(book).length} book positions to public/book.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
