// Essential endgames, practised against Stockfish at full strength.
export interface EndgameDrill {
  id: string;
  name: string;
  fen: string;
  goal: 'win' | 'draw';
  /** For draw goals: survive this many of your own moves. */
  surviveMoves?: number;
  /** For win goals: give mate within this many of your moves (soft target). */
  par?: number;
  level: 'beginner' | 'intermediate' | 'advanced';
  explain: string;
  tips: string[];
}

export const ENDGAMES: EndgameDrill[] = [
  {
    id: 'kq-k',
    name: 'Queen mate',
    fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    goal: 'win',
    par: 10,
    level: 'beginner',
    explain: 'Use the queen to shrink the king’s box, then bring your own king up to help deliver mate on the edge.',
    tips: ['Keep the queen a knight’s move away from the enemy king.', 'Once the king is on the edge, stop and walk your king over.', 'Always check for stalemate before each queen move!'],
  },
  {
    id: 'kr-k',
    name: 'Rook mate',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    goal: 'win',
    par: 18,
    level: 'beginner',
    explain: 'The rook cuts the king off along a rank or file; your king takes the opposition so the rook can push the box smaller.',
    tips: ['Cut the king off with the rook, then bring your king closer.', 'When the kings face each other, a rook check drives the king back.', 'Use a waiting rook move when you need to give the move to Black.'],
  },
  {
    id: 'two-rooks',
    name: 'Two-rook ladder',
    fen: '8/8/3k4/8/8/8/8/R3K2R w - - 0 1',
    goal: 'win',
    par: 8,
    level: 'beginner',
    explain: 'The rooks take turns checking and guarding, walking the king to the edge like a ladder.',
    tips: ['One rook cuts off a rank, the other checks on the next rank.', 'If the king attacks a rook, move it to the far side of the board.'],
  },
  {
    id: 'kp-sixth',
    name: 'King and pawn: the key squares',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    goal: 'win',
    par: 12,
    level: 'intermediate',
    explain: 'With your king on the sixth rank in front of the pawn, you win no matter who is to move. Use the opposition to push the defending king aside.',
    tips: ['Lead with the king, not the pawn.', 'Taking the opposition means the kings face each other with one square between, and the other side has to move.'],
  },
  {
    id: 'kp-defend',
    name: 'Defend king vs king and pawn',
    fen: '8/8/4k3/8/4P3/4K3/8/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 25,
    level: 'intermediate',
    explain: 'Stay in front of the pawn and keep the opposition. If White’s king can’t get in front of its pawn, it’s a draw.',
    tips: ['Back straight down in front of the pawn when you lose the opposition.', 'When White’s king and pawn reach the 6th/7th, step back to the last rank in front of the pawn.'],
  },
  {
    id: 'lucena',
    name: 'Lucena: build a bridge',
    fen: '3K4/3P2k1/8/8/8/8/2r5/4R3 w - - 0 1',
    goal: 'win',
    par: 15,
    level: 'advanced',
    explain: 'The most important winning rook endgame. Use your rook to shelter your king from checks (the “bridge”) so the pawn can promote.',
    tips: ['Step the king out from in front of the pawn when it’s safe (here Ke7 works).', 'When the checks start, bring the rook to the fourth rank and block a check with it: that’s the bridge.'],
  },
  {
    id: 'philidor',
    name: 'Philidor: third-rank defence',
    fen: '3k4/7R/8/3PK3/8/8/8/r7 b - - 0 1',
    goal: 'draw',
    surviveMoves: 25,
    level: 'advanced',
    explain: 'The key drawing method in rook endgames. Keep your rook on your third rank to stop the enemy king advancing; when the pawn steps forward, check from behind.',
    tips: ['Get your rook to the sixth rank (...Ra6) so White’s king can’t step forward.', 'Once the pawn moves to the sixth, drop the rook to the back and check from behind.'],
  },
];
