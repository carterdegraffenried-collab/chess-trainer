# Chess Trainer

A free, offline-first chess training app you install on your phone from the browser (a PWA). It learns how you play
and builds your daily training around your weak spots.

**Open it:** https://carterdegraffenried-collab.github.io/chess-trainer/
On iPhone: open the link in Safari → Share → **Add to Home Screen**. After the first load it works with no connection.

## What's inside

- **Today**: a daily plan (opening reviews due, puzzles, mistakes from your own games, an endgame drill), streak,
  tactics rating, weak themes and coach's notes.
- **Tactics**: puzzles from the Lichess puzzle database. "Smart mix" sends ~60% of puzzles to your weakest themes,
  at a rating that tracks yours. You can also pick a theme.
- **Openings**: a built-in repertoire (Italian, Ruy Lopez, Queen's Gambit, London, Alapin; 1...e5, Caro-Kann,
  Scandinavian, Najdorf, QGD, King's Indian) with key ideas, a step-through "Learn" mode and spaced-repetition drills.
- **Play**: Stockfish at 10 strength levels, plus essential endgame drills (queen/rook mates, key squares,
  Lucena, Philidor).
- **Games**: import your games from Chess.com and/or Lichess (set usernames in Settings), analyse them on-device with
  Stockfish, see accuracy, an eval graph and your mistakes. Every mistake becomes a training position you re-drill
  on a spaced-repetition schedule, and error types (hanging pieces, missed tactics, missed mates…) feed back into which
  puzzles you get.

### Learning from your own games (10-minute games by default)

- **Home → Your biggest habits**: your mistakes grouped into recurring patterns (hanging your queen, losing a rook,
  missing forks, back-rank weakness…), ranked by how many games they cost you. Tap one to drill only those positions.
- **Learn → Your repertoire**: the openings you actually play, where you usually leave known theory, the move where
  you most often lose the edge, and one-tap drills for your main line or the fix.
- **Play → Turning points**: the 3–5 moments per game where the result swung. Replay each for 5 moves against
  full-strength Stockfish and try to keep the position.
- **Review → Mistake patterns / Time use**: the full pattern breakdown, plus clock analysis from your games
  (time per phase, how your clock runs down, error rates when playing fast or under a minute). Each game review
  shows its clock chart, time spent per move and its turning points.

The opening book (`public/book.json`) is built from the Lichess chess-openings dataset with
`node scripts/build-book.mjs`.

## Your data

Everything is stored on your device (IndexedDB). Nothing is uploaded. Use **Settings → Export backup** regularly,
and **Restore backup** on a new phone. Note: on iPhone the home-screen app and Safari keep separate storage.

Friends can use the same link; each person's progress stays on their own phone.

## Development

```bash
npm install
npm run dev     # local dev server (uses a 5-puzzle sample pack)
npm test        # unit tests
npm run build   # production build in dist/
```

CI (`.github/workflows/deploy.yml`) builds the full puzzle pack from the Lichess database, runs tests and deploys to
GitHub Pages on every push to `main`.

## Credits and license

GPL-3.0-or-later. Uses [Stockfish](https://stockfishchess.org/) 19 via [stockfish.js](https://github.com/nmrugg/stockfish.js)
(GPL-3.0, single-threaded lite build so no special server headers are needed),
[chessground](https://github.com/lichess-org/chessground) (GPL-3.0), [chess.js](https://github.com/jhlywa/chess.js) (BSD-2),
the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0) and the
[Lichess chess-openings](https://github.com/lichess-org/chess-openings) dataset (CC0).
