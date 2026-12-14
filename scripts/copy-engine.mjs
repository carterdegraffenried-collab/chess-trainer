// Copies the single-threaded "lite" Stockfish build (GPL-3.0) into public/engine.
// This flavor needs no cross-origin isolation headers, so it runs on GitHub Pages.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('stockfish/package.json'));
const out = join(process.cwd(), 'public', 'engine');
mkdirSync(out, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  const src = join(pkgDir, 'bin', f);
  if (!existsSync(src)) throw new Error(`Missing engine file ${src}`);
  copyFileSync(src, join(out, f));
}
copyFileSync(join(pkgDir, 'Copying.txt'), join(out, 'COPYING.txt'));
console.log('Stockfish copied to public/engine');
