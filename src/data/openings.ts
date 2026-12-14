// Built-in opening repertoire. Lines are in SAN, space separated, from the
// starting position. `side` is the color you play. Every line is checked for
// legality in tests/openings.test.ts.

export interface OpeningLine {
  id: string;
  name: string;
  moves: string;
  note: string;
}

export interface Opening {
  id: string;
  name: string;
  side: 'white' | 'black';
  against?: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  summary: string;
  ideas: string[];
  lines: OpeningLine[];
}

export const OPENINGS: Opening[] = [
  {
    id: 'italian',
    name: 'Italian Game',
    side: 'white',
    against: '1...e5',
    level: 'beginner',
    summary: 'Develop fast, aim your bishop at f7, and build a big centre with c3 and d4.',
    ideas: [
      'Bc4 eyes the weak f7 square, which only the black king defends early on.',
      'c3 prepares d4 to take the whole centre; d3 is the slower, safer setup.',
      'Castle early, then use Re1, Nbd2-f1-g3 to bring pieces to the kingside.',
      'In slow lines the a4 push gains queenside space and keeps your bishop safe.',
    ],
    lines: [
      { id: 'italian-main', name: 'Giuoco Piano: c3 & d4', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3', note: 'Qb3 hits d5 and b7 at once. Black usually plays Nce7 or Na5 to defend.' },
      { id: 'italian-slow', name: 'Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4', note: 'A slow manoeuvring game. a4 stops ...b5 from gaining space with tempo on your bishop.' },
      { id: 'italian-twoknights', name: 'Two Knights with d3', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3', note: 'd3 avoids the sharp Fried Liver lines and keeps a solid, flexible centre.' },
    ],
  },
  {
    id: 'ruy',
    name: 'Ruy Lopez',
    side: 'white',
    against: '1...e5',
    level: 'intermediate',
    summary: "Pressure the knight that defends e5. The classical way to play for a long-term edge.",
    ideas: [
      'Bb5 attacks the defender of e5, but Nxe5 is not yet a threat because ...Qd4 or ...Qg5 wins it back.',
      'After ...a6 Ba4 keep the pin; after Bb3 the bishop points at f7 from a safe square.',
      'c3, h3 and d4 build the ideal pawn centre; the knight often travels b1-d2-f1-g3.',
      'The Exchange (Bxc6) gives Black the bishop pair but a worse pawn structure for the endgame.',
    ],
    lines: [
      { id: 'ruy-closed', name: 'Closed Ruy Lopez', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', note: 'h3 stops ...Bg4 so you can play d4 without the pin.' },
      { id: 'ruy-berlin', name: 'Berlin Defence endgame', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3', note: 'Queens are off early. White has the kingside pawn majority; Black has the bishop pair.' },
      { id: 'ruy-exchange', name: 'Exchange Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4', note: "Your healthy 4-vs-3 kingside majority can make a passed pawn; Black's doubled pawns can't." },
    ],
  },
  {
    id: 'qgd-white',
    name: "Queen's Gambit",
    side: 'white',
    against: '1...d5',
    level: 'beginner',
    summary: "Offer the c-pawn to pull Black's d-pawn away from the centre.",
    ideas: [
      "c4 is not a real gambit: after ...dxc4 you usually win the pawn back with e3 and Bxc4.",
      'Bg5 pins the f6 knight that defends d5.',
      "The minority attack (b4-b5) is White's standard plan against Black's queenside pawns.",
      'Against the Slav, a4 stops ...b5 from holding the extra pawn.',
    ],
    lines: [
      { id: 'qg-qgd', name: 'Declined: Tartakower setup', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 Be2', note: 'Black fianchettoes the light-squared bishop, the hardest piece to develop in the QGD.' },
      { id: 'qg-qga', name: 'Accepted', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 a4', note: 'You regain the pawn with a lead in development. Black will hit your centre with ...c5.' },
      { id: 'qg-slav', name: 'Slav', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O', note: 'Black develops the bishop to f5 before ...e6, solving its usual problem piece.' },
    ],
  },
  {
    id: 'london',
    name: 'London System',
    side: 'white',
    level: 'beginner',
    summary: 'The same easy setup against almost anything: d4, Bf4, e3, Nf3, c3, Bd3.',
    ideas: [
      'Get the dark-squared bishop out to f4 before playing e3.',
      'The pyramid d4-e3-c3 is very hard to break; meet ...Bd6 with Bg3 to keep your bishop.',
      'Ne5 followed by f4 or a kingside pawn storm is a common attacking plan.',
      "Watch out for ...Qb6 hitting b2 early; Qb3 or Qc1 are typical answers.",
    ],
    lines: [
      { id: 'london-d5', name: 'vs ...d5 and ...c5', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3', note: 'Bg3 keeps the bishop pair; if Black trades on g3, hxg3 opens your h-file.' },
      { id: 'london-kid', name: 'vs King’s Indian setup', moves: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3', note: "h3 gives the bishop a retreat on h2 when Black plays ...Nh5." },
    ],
  },
  {
    id: 'alapin',
    name: 'Alapin vs the Sicilian',
    side: 'white',
    against: '1...c5',
    level: 'beginner',
    summary: 'Avoid the mountain of Open Sicilian theory: c3 prepares d4 and a classical centre.',
    ideas: [
      'c3 means that when Black takes on d4 you can recapture with a pawn.',
      'Against ...Nf6, push e5 and chase the knight; against ...d5, develop fast with d4 and Nf3.',
      'Your d4 pawn may become isolated. That is fine; it gives your pieces open lines.',
    ],
    lines: [
      { id: 'alapin-nf6', name: '2...Nf6', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4', note: 'Bc4 hits the d5 knight right away and develops with tempo.' },
      { id: 'alapin-d5', name: '2...d5', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 Bg4 Be2 e6 O-O Nc6 h3', note: 'Without the c3 knight, Black’s queen is safe in the centre. Aim for h3 and c4 to gain time.' },
    ],
  },
  {
    id: 'e5-black',
    name: '1...e5 (Open Games)',
    side: 'black',
    against: '1.e4',
    level: 'beginner',
    summary: 'Meet 1.e4 with 1...e5 and fight for the centre with classical development.',
    ideas: [
      'Match White in the centre and develop knights before bishops.',
      'Against the Italian, ...d6 and ...a6 give your bishop a safe home on a7.',
      'Against the Ruy Lopez, ...a6 and ...b5 kick the bishop; don\'t rush ...b5 before castling.',
      'Against the Scotch, ...Nf6 and ...Qe7 pressure e4 and e5.',
    ],
    lines: [
      { id: 'e5-italian', name: 'vs Italian', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O', note: 'Next come ...a6 and ...Ba7 so the bishop can’t be hit by d4 or b4.' },
      { id: 'e5-ruy', name: 'vs Ruy Lopez (Closed)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O', note: 'A classical setup. ...Na5 and ...c5 is the main plan to gain queenside space.' },
      { id: 'e5-scotch', name: 'vs Scotch', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6', note: 'The pin on the c4 pawn holds your knight in the centre for a moment.' },
    ],
  },
  {
    id: 'caro',
    name: 'Caro-Kann Defence',
    side: 'black',
    against: '1.e4',
    level: 'beginner',
    summary: 'Rock-solid: support ...d5 with ...c6 and get your light-squared bishop out before ...e6.',
    ideas: [
      '...c6 then ...d5 challenges e4 without blocking your bishop.',
      'Develop the bishop to f5 or g4 before playing ...e6.',
      'In the Advance, hit White’s pawn chain at its base with ...c5.',
      'Endgames are often good for you thanks to the healthy pawn structure.',
    ],
    lines: [
      { id: 'caro-classical', name: 'Classical', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6', note: 'Trading the light-squared bishops leaves you solid with no bad pieces.' },
      { id: 'caro-advance', name: 'Advance', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7', note: '...c5 attacks d4, the base of the white pawn chain.' },
      { id: 'caro-exchange', name: 'Exchange', moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7', note: 'Symmetrical structure; the minority attack ...b5-b4 is your long-term plan.' },
    ],
  },
  {
    id: 'scandi',
    name: 'Scandinavian Defence',
    side: 'black',
    against: '1.e4',
    level: 'beginner',
    summary: 'Hit e4 immediately with 1...d5. Simple, forcing, and little theory.',
    ideas: [
      'After 2.exd5 Qxd5 3.Nc3, put the queen on a5 or d6 where it is safe.',
      'Develop the bishop to f5 or g4, then ...e6, ...c6 and castle.',
      'Your structure (c6/e6) is very solid; White gets a small space edge.',
    ],
    lines: [
      { id: 'scandi-qa5', name: '3...Qa5', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6 Bd2 c6', note: 'Watch out for Nd5 ideas once your queen is on a5; ...c6 covers d5.' },
      { id: 'scandi-qd6', name: '3...Qd6', moves: 'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6', note: '...a6 keeps White’s knight off b5, where it would hit your queen and c7.' },
    ],
  },
  {
    id: 'najdorf',
    name: 'Sicilian Najdorf',
    side: 'black',
    against: '1.e4',
    level: 'advanced',
    summary: 'The sharpest reply to 1.e4. Counter-attack on the queenside while White attacks your king.',
    ideas: [
      '...a6 controls b5 and prepares ...e5 or ...e6 and ...b5.',
      'In the English Attack (Be3, f3, Qd2) you push ...b5-b4 and race on the queenside.',
      'The exchange sacrifice ...Rxc3 is a classic Najdorf weapon.',
    ],
    lines: [
      { id: 'najdorf-english', name: 'English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O', note: 'Next: ...Nbd7, ...b5 and ...Rc8 with play down the c-file.' },
      { id: 'najdorf-bg5', name: '6.Bg5', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7', note: 'A classical setup. Your king often stays in the centre for a while; ...Nbd7 and ...b5 come next.' },
    ],
  },
  {
    id: 'qgd-black',
    name: "Queen's Gambit Declined",
    side: 'black',
    against: '1.d4',
    level: 'beginner',
    summary: 'Hold d5 with ...e6 and develop calmly. One of the most trusted defences ever.',
    ideas: [
      '...e6 supports d5; your light-squared bishop is the piece that needs care.',
      'Freeing breaks: ...c5 or ...e5 once your pieces are developed.',
      'Against the London, ...c5 and ...Qb6 pressure d4 and b2.',
    ],
    lines: [
      { id: 'qgd-tartakower', name: 'Tartakower', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6', note: '...b6 and ...Bb7 solve the bishop problem.' },
      { id: 'qgd-exchange', name: 'vs Exchange Variation', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7 Bd3 Nbd7 Qc2 O-O Nf3 Re8', note: 'Expect the minority attack b4-b5; build kingside play with ...Nf8-g6.' },
      { id: 'qgd-london', name: 'vs London', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6', note: 'A solid mirror setup; ...b6 and ...Bb7 complete development.' },
    ],
  },
  {
    id: 'kid',
    name: "King's Indian Defence",
    side: 'black',
    against: '1.d4',
    level: 'advanced',
    summary: 'Let White build a big centre, then strike it with ...e5 and attack on the kingside.',
    ideas: [
      'Fianchetto, castle, then strike with ...e5 (or ...c5).',
      'When White closes the centre with d5, your plan is ...Nh5/...Ne8, ...f5 and a kingside pawn storm.',
      'White attacks on the queenside with c5; it is a race.',
    ],
    lines: [
      { id: 'kid-classical', name: 'Classical', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7', note: 'The Mar del Plata: ...Nd7 or ...Ne8 and ...f5 next.' },
    ],
  },
];

export const lineSide = (lineId: string) => OPENINGS.find((o) => o.lines.some((l) => l.id === lineId))?.side;
export const findLine = (lineId: string) => {
  for (const o of OPENINGS) {
    const l = o.lines.find((x) => x.id === lineId);
    if (l) return { opening: o, line: l };
  }
  return null;
};
