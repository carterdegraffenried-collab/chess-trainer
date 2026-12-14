// Small fallback puzzle pack used when the Lichess database can't be downloaded
// at build time. Same row format as the main pack: [id, fen, moves, rating, themes].
// The first move in `moves` is the opponent's move; the solver plays the rest.
export const SEED_PUZZLES = [
  ['seed01', 'r5k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1', 'a8a7 d1d8', 600, 'backRankMate mateIn1 mate endgame'],
  ['seed02', 'r5rk/6pp/8/6N1/8/8/8/6K1 b - - 0 1', 'a8a6 g5f7', 700, 'smotheredMate mateIn1 mate middlegame'],
  ['seed03', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'g8f6 h5f7', 500, 'mateIn1 mate opening'],
  ['seed04', 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4 d8h4', 400, 'mateIn1 mate opening'],
  ['seed05', '6k1/p4ppp/8/8/8/6Q1/5PPP/6K1 b - - 0 1', 'a7a6 g3b8', 600, 'backRankMate mateIn1 mate middlegame'],
];
