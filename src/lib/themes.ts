// Human-friendly names for Lichess puzzle themes, plus how mistakes found in
// your own games map onto puzzle themes (so the trainer drills what you miss).
export const THEME_NAMES: Record<string, string> = {
  fork: 'Forks',
  pin: 'Pins',
  skewer: 'Skewers',
  discoveredAttack: 'Discovered attacks',
  doubleCheck: 'Double check',
  hangingPiece: 'Hanging pieces',
  trappedPiece: 'Trapped pieces',
  attraction: 'Attraction',
  deflection: 'Deflection',
  decoy: 'Decoy',
  clearance: 'Clearance',
  interference: 'Interference',
  xRayAttack: 'X-ray attacks',
  zugzwang: 'Zugzwang',
  intermezzo: 'In-between moves',
  quietMove: 'Quiet moves',
  sacrifice: 'Sacrifices',
  defensiveMove: 'Defense',
  capturingDefender: 'Remove the defender',
  exposedKing: 'Exposed king',
  kingsideAttack: 'Kingside attack',
  queensideAttack: 'Queenside attack',
  backRankMate: 'Back-rank mate',
  smotheredMate: 'Smothered mate',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mate: 'Checkmates',
  promotion: 'Promotion',
  advancedPawn: 'Advanced pawns',
  endgame: 'Endgame tactics',
  rookEndgame: 'Rook endgames',
  pawnEndgame: 'Pawn endgames',
  bishopEndgame: 'Bishop endgames',
  knightEndgame: 'Knight endgames',
  queenEndgame: 'Queen endgames',
  opening: 'Opening tactics',
  middlegame: 'Middlegame tactics',
  equality: 'Saving the game',
  advantage: 'Winning an advantage',
  crushing: 'Crushing blows',
};

/** Themes offered in the "pick a theme" list. */
export const CORE_THEMES = [
  'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'trappedPiece',
  'deflection', 'attraction', 'capturingDefender', 'sacrifice', 'defensiveMove',
  'backRankMate', 'mateIn1', 'mateIn2', 'mateIn3', 'kingsideAttack', 'promotion',
  'zugzwang', 'intermezzo', 'quietMove', 'endgame', 'rookEndgame', 'pawnEndgame',
];

export const MOTIF_NAMES: Record<string, string> = {
  missedMate: 'Missed a checkmate',
  allowedMate: 'Allowed a checkmate',
  hungMaterial: 'Left material hanging',
  missedTactic: 'Missed a tactic',
  missedWin: 'Missed a winning move',
  positional: 'Positional slip',
};

export const MOTIF_THEMES: Record<string, string[]> = {
  missedMate: ['mateIn1', 'mateIn2', 'mateIn3', 'mate'],
  allowedMate: ['defensiveMove', 'backRankMate', 'exposedKing'],
  hungMaterial: ['hangingPiece', 'defensiveMove', 'trappedPiece'],
  missedTactic: ['fork', 'pin', 'skewer', 'discoveredAttack', 'capturingDefender'],
  missedWin: ['advantage', 'crushing', 'sacrifice'],
  positional: ['quietMove', 'defensiveMove'],
};

export const themeName = (t: string) => THEME_NAMES[t] ?? t;
