import { describe, expect, it } from 'vitest';
// @ts-expect-error node types are not installed; vitest runs in node
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import type { Game, Mistake, GameAnalysis } from '../src/lib/db';
import { theoryExit, bookMoves, type Book } from '../src/lib/book';
import { buildRepertoire, firstMoves, leakFixLine } from '../src/lib/repertoire';
import { criticalMoments, replaySucceeded } from '../src/lib/moments';
import { tagMistake, patternStats } from '../src/lib/patterns';
import { timeUse, endReasonOf } from '../src/lib/timeuse';
import { newCard } from '../src/lib/srs';
import { moveToUci } from '../src/lib/chessutil';

const book = JSON.parse(readFileSync('public/book.json', 'utf8')) as Book;

/** Builds a PGN with clock comments: `secs[i]` = seconds spent on ply i. */
function pgnWithClocks(sans: string[], secs: number[], base = 600, result = '0-1', extra = '') {
  const left = [base, base];
  let body = '';
  sans.forEach((s, i) => {
    left[i % 2] -= secs[i] ?? 2;
    const t = left[i % 2];
    const clk = `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;
    body += `${i % 2 === 0 ? `${i / 2 + 1}. ` : ''}${s} {[%clk ${clk}]} `;
  });
  return `[Event "Live"]\n[TimeControl "${base}"]\n${extra}\n${body}${result}`;
}

function fens(sans: string[]) {
  const c = new Chess();
  const out = [c.fen()];
  const ucis: string[] = [];
  for (const s of sans) {
    const m = c.move(s);
    ucis.push(moveToUci(m));
    out.push(c.fen());
  }
  return { fens: out, ucis };
}

// Blackburne Shilling trap: White (the user) blunders with 5.Nxf7?? and gets mated.
const TRAP = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'.split(' ');

function trapGame(id: string, opts: Partial<Game> = {}): Game {
  const { fens: fs } = fens(TRAP);
  const evals: number[] = fs.map((_, i) => (i < 8 ? 30 : i === 8 ? 150 : -800));
  evals[fs.length - 1] = -1000;
  const judgements: GameAnalysis['judgements'] = fs.map((_, i) => (i === 9 ? 'blunder' : i === 0 ? null : 'best'));
  const best = fs.map((_, i) => (i === 8 ? 'c4f7' : ''));
  const pvs = fs.map((_, i) => (i === 8 ? ['c4f7', 'e8e7'] : i === 9 ? ['g5g2', 'd2d3', 'g2h1', 'e1d2'] : []));
  return {
    id,
    source: 'chesscom',
    pgn: pgnWithClocks(TRAP, [1, 1, 2, 2, 3, 3, 30, 5, 2, 4, 3, 3, 3, 3], 600, '0-1', '[Termination "rival won by checkmate"]'),
    white: 'me',
    black: 'rival',
    userColor: 'white',
    result: 'loss',
    date: 1,
    timeControl: '600',
    analysis: { depth: 12, accuracy: 60, counts: { inaccuracy: 0, mistake: 0, blunder: 1 }, evals, judgements, best, pvs, analysedAt: 0 },
    ...opts,
  };
}

describe('opening book', () => {
  it('names the opening and finds where theory ends', () => {
    const { fens: fs } = fens(TRAP);
    const ex = theoryExit(book, fs, TRAP, 'white')!;
    expect(ex.opening).toMatch(/Italian|Blackburne|Two Knights|Giuoco/);
    expect(ex.ply).toBeGreaterThan(4);
  });
  it('lists book moves', () => {
    expect(bookMoves(book, new Chess().fen())).toContain('e4');
  });
});

describe('critical moments', () => {
  it('finds the blunder as a turning point', () => {
    const ms = criticalMoments(trapGame('g1'));
    expect(ms[0].played).toBe('Nxf7');
    expect(ms[0].best).toBe('Bxf7+');
    expect(ms[0].moveNumber).toBe(5);
  });
  it('judges replays against the target', () => {
    expect(replaySucceeded(150, 120)).toBe(true);
    expect(replaySucceeded(150, -300)).toBe(false);
  });
});

describe('blunder patterns', () => {
  const g = trapGame('g1');
  const m: Mistake = {
    id: 'g1#9', gameId: 'g1', ply: 9, fen: fens(TRAP).fens[8], played: 'e5f7', playedSan: 'Nxf7', best: 'c4f7', bestSan: 'Bxf7+',
    pv: [], loss: 0.6, judgement: 'blunder', phase: 'opening', motifs: ['hungMaterial'], card: newCard('x'),
  };
  it('tags losing a rook and marks it decisive', () => {
    const t = tagMistake(m, g, null);
    expect(t.tags).toContain('hangRook');
    expect(t.tags).toContain('openingSlip');
    expect(t.decisive).toBe(true);
  });
  it('aggregates across games', () => {
    const stats = patternStats([g, trapGame('g2')], [m, { ...m, id: 'g2#9', gameId: 'g2' }]);
    const rook = stats.find((s) => s.def.id === 'hangRook')!;
    expect(rook.count).toBe(2);
    expect(rook.games).toBe(2);
    expect(rook.decisive).toBe(2);
  });
  it('counts a lost game once even with two decisive mistakes in it', () => {
    const stats = patternStats([g], [m, { ...m, id: 'g1#99' }]);
    const rook = stats.find((s) => s.def.id === 'hangRook')!;
    expect(rook.count).toBe(2);
    expect(rook.decisive).toBe(1);
  });
});

describe('repertoire', () => {
  it('groups your games by opening and finds your usual slip', () => {
    const games = [trapGame('a'), trapGame('b'), trapGame('c', { result: 'win' })];
    const rep = buildRepertoire(games, book);
    expect(rep[0].games).toBe(3);
    expect(rep[0].side).toBe('white');
    expect(rep[0].leak?.san).toBe('Nxf7');
    expect(rep[0].leak?.count).toBe(3);
    expect(leakFixLine(rep[0].leak!)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Bxf7+']);
    expect(rep[0].mainLine.length % 2).toBe(1);
  });
  it('counts first moves', () => {
    expect(firstMoves([trapGame('a')]).white[0]).toMatchObject({ move: 'e4', n: 1, share: 1 });
  });
});

describe('time use', () => {
  it('measures clock use and losses on time', () => {
    const t = timeUse([trapGame('a'), trapGame('b', { endReason: 'time' })])!;
    expect(t.games).toBe(2);
    expect(t.lossesOnTime).toBe(1);
    expect(t.avgByPhase.opening).toBeGreaterThan(0);
    expect(t.insights.length).toBeGreaterThan(0);
  });
  it('reads the end reason from the PGN header', () => {
    expect(endReasonOf(trapGame('a'))).toBe('checkmate');
  });
});
