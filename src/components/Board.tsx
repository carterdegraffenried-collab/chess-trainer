import { useEffect, useRef } from 'preact/hooks';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Color } from '../lib/chessutil';

export interface BoardProps {
  fen: string;
  orientation: Color;
  turnColor?: Color;
  /** Which side the user may move. Omit for a view-only board. */
  movableColor?: Color | 'both';
  dests?: Map<Key, Key[]>;
  lastMove?: [string, string] | null;
  check?: Color | false;
  shapes?: DrawShape[];
  coordinates?: boolean;
  onMove?: (orig: string, dest: string) => void;
  /** White's winning percentage (0-100) to show an evaluation bar; omit for none. */
  evalPct?: number | null;
}

export function Board(p: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMove = useRef(p.onMove);
  onMove.current = p.onMove;

  const config = () => ({
    fen: p.fen,
    orientation: p.orientation,
    turnColor: p.turnColor,
    lastMove: p.lastMove ? (p.lastMove as Key[]) : undefined,
    check: p.check || false,
    coordinates: p.coordinates ?? true,
    // Never use viewOnly: chessground only binds touch/mouse handlers when the
    // board is created interactive, so a board that starts view-only (e.g. a
    // puzzle before the opponent's first move) could never be moved on later.
    // Leaving movable.color undefined blocks moves instead.
    viewOnly: false,
    movable: {
      free: false,
      color: p.movableColor,
      dests: p.dests ?? new Map(),
      showDests: true,
      events: { after: (o: Key, d: Key) => onMove.current?.(o, d) },
    },
    premovable: { enabled: false },
    drawable: { enabled: true, visible: true, autoShapes: p.shapes ?? [] },
    animation: { enabled: true, duration: 180 },
    highlight: { lastMove: true, check: true },
  });

  useEffect(() => {
    if (!el.current) return;
    api.current = Chessground(el.current, config());
    return () => api.current?.destroy();
  }, []);

  useEffect(() => {
    api.current?.set(config());
  });

  return (
    <div class={`board-wrap ${p.evalPct != null ? 'with-bar' : ''}`}>
      {p.evalPct != null && (
        <div class={`evalbar ${p.orientation === 'black' ? 'flip' : ''}`}>
          <div class="evalbar-white" style={{ height: `${p.evalPct}%` }} />
        </div>
      )}
      <div ref={el} class="cg-wrap" />
    </div>
  );
}
