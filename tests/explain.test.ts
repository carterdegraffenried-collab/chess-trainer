import { describe, expect, it } from 'vitest';
import { explain, materialSwing } from '../src/lib/explain';

describe('explanations', () => {
  it('measures material after both sides move', () => {
    // White queen takes a defended pawn on d5 and gets taken.
    const fen = '4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1';
    expect(materialSwing(fen, ['d1d5', 'c6d5'], 'w')).toBe(-8);
  });
  it('explains a hung piece', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    // Ba6?? just drops the bishop to ...bxa6.
    const e = explain({
      fen,
      played: 'f1a6',
      best: 'g1f3',
      bestPv: ['g1f3', 'b8c6'],
      replyPv: ['b7a6', 'g1f3'],
      before: { cp: 30 },
      after: { cp: -300 },
    });
    expect(e.yours[0]).toMatch(/bishop on a6/);
  });
  it('explains a fork', () => {
    // White knight jumps to c7 forking king on e8 and rook on a8.
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const e = explain({ fen, played: 'e1e2', best: 'b5c7', bestPv: ['b5c7', 'e8d7', 'c7a8'], replyPv: ['a8a1'], before: { cp: 500 }, after: { cp: 0 } });
    expect(e.better.join(' ')).toMatch(/fork/);
  });
  it('explains a missed mate', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    const e = explain({ fen, played: 'g1f1', best: 'd1d8', bestPv: ['d1d8'], replyPv: ['g8f8'], before: { mate: 1 }, after: { cp: 500 } });
    expect(e.better[0]).toMatch(/checkmate in 1/);
    expect(e.yours.join(' ')).toMatch(/forced checkmate/);
  });
});

import { recentTips } from '../src/lib/tips';
import type { Game, Mistake } from '../src/lib/db';
import { newCard } from '../src/lib/srs';

describe('recent tips', () => {
  const game = (i: number): Game => ({
    id: `g${i}`, source: 'chesscom', pgn: '', white: 'me', black: 'x', userColor: 'white', result: 'loss', date: i,
    analysis: { depth: 12, accuracy: 70, counts: { inaccuracy: 0, mistake: 0, blunder: 0 }, evals: [], judgements: [], best: [], analysedAt: 0 },
  });
  const mistake = (g: number, motif: string): Mistake => ({
    id: `m${g}${motif}`, gameId: `g${g}`, ply: 20, fen: '', played: '', playedSan: '', best: '', bestSan: '', pv: [], loss: 0.4,
    judgement: 'blunder', phase: 'middlegame', motifs: [motif], card: newCard('x'),
  });
  it('asks for games when there are too few', () => {
    expect(recentTips([game(1)], [])[0].title).toMatch(/Analyse/);
  });
  it('turns repeated hung pieces into a tip', () => {
    const games = [1, 2, 3, 4, 5].map(game);
    const ms = [1, 2, 3].map((g) => mistake(g, 'hungMaterial'));
    expect(recentTips(games, ms)[0].title).toMatch(/hanging 3 times/);
  });
});
