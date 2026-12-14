import { describe, expect, it } from 'vitest';
import { fmtMoves, moveLabel } from '../src/screens/MyRepertoire';
import { clockText } from '../src/components/LineChart';

describe('move formatting', () => {
  it('numbers moves from the start', () => {
    expect(fmtMoves(['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3');
  });
  it('starts mid-game with a black move', () => {
    expect(fmtMoves(['Nf6', 'Bc4'], 3)).toBe('2… Nf6 3. Bc4');
  });
  it('labels plies', () => {
    expect(moveLabel(1, 'e4')).toBe('1. e4');
    expect(moveLabel(6, 'Nf6')).toBe('3… Nf6');
  });
  it('formats clocks', () => {
    expect(clockText(545.4)).toBe('9:05');
    expect(clockText(-3)).toBe('0:00');
  });
});
