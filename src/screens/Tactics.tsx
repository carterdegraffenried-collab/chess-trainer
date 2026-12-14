import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { addAttempt, getSettings, kvGet, kvSet, recentAttempts } from '../lib/db';
import { checkColor, isPromotion, playUci, toColor, toDests, type Color } from '../lib/chessutil';
import { loadPack, pickPuzzle, type Puzzle, type PuzzlePack } from '../lib/puzzles';
import { go, loadProfile } from '../lib/store';
import { updateRating } from '../lib/elo';
import { CORE_THEMES, themeName } from '../lib/themes';
import type { Profile } from '../lib/profile';

type Status = 'loading' | 'playing' | 'wrong' | 'solved' | 'failed' | 'empty';

export function Tactics({ theme }: { theme?: string }) {
  const [pack, setPack] = useState<PuzzlePack>();
  const [profile, setProfile] = useState<Profile>();
  const [coords, setCoords] = useState(true);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState(new Chess().fen());
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [delta, setDelta] = useState<number | null>(null);
  const [session, setSession] = useState({ solved: 0, failed: 0 });
  const [, setTick] = useState(0);
  const chess = useRef(new Chess());
  const step = useRef(0);
  const erred = useRef(false);
  const recorded = useRef(false);
  const recent = useRef(new Set<string>());

  useEffect(() => {
    void (async () => {
      const [p, prof, s, atts] = await Promise.all([loadPack(), loadProfile(), getSettings(), recentAttempts(400)]);
      for (const a of atts) if (a.kind === 'puzzle') recent.current.add(a.ref);
      setPack(p);
      setProfile(prof);
      setCoords(s.coordinates);
    })();
  }, []);

  useEffect(() => {
    if (pack && profile) next();
  }, [pack, theme, !!profile]);

  const orientation: Color = useMemo(() => {
    if (!puzzle) return 'white';
    return toColor(puzzle.fen.split(' ')[1] === 'w' ? 'b' : 'w');
  }, [puzzle]);

  function sync() {
    setFen(chess.current.fen());
    setTick((t) => t + 1); // forces the board to resync even if the FEN is unchanged
  }

  function next() {
    if (!pack || !profile) return;
    const p = pickPuzzle(pack.puzzles, profile, { theme, exclude: recent.current });
    setDelta(null);
    setShapes([]);
    if (!p) {
      setStatus('empty');
      return;
    }
    recent.current.add(p.id);
    setPuzzle(p);
    chess.current = new Chess(p.fen);
    step.current = 0;
    erred.current = false;
    recorded.current = false;
    setLastMove(null);
    setStatus('playing');
    sync();
    setTimeout(() => {
      const m = playUci(chess.current, p.moves[0]);
      if (m) setLastMove([m.from, m.to]);
      step.current = 1;
      sync();
    }, 500);
  }

  async function record(success: boolean) {
    if (recorded.current || !puzzle || !profile) return;
    recorded.current = true;
    const attempts = profile.puzzleAttempts;
    const before = await kvGet<number>('puzzleRating', 1200);
    const after = updateRating(before, puzzle.rating, success, attempts);
    await kvSet('puzzleRating', after);
    await addAttempt({ kind: 'puzzle', ref: puzzle.id, themes: puzzle.themes, success, rating: puzzle.rating, at: Date.now() });
    setDelta(after - before);
    setSession((s) => (success ? { ...s, solved: s.solved + 1 } : { ...s, failed: s.failed + 1 }));
    // Re-learn from every attempt so the next pick reflects it.
    setProfile(await loadProfile());
  }

  function onMove(orig: string, dest: string) {
    if (!puzzle || status === 'solved' || status === 'failed') return;
    const expected = puzzle.moves[step.current];
    let uci = orig + dest;
    if (isPromotion(chess.current, orig, dest)) uci += expected?.startsWith(uci) ? expected[4] : 'q';
    const probe = new Chess(chess.current.fen());
    const pm = playUci(probe, uci);
    const correct = uci === expected || (pm && probe.isCheckmate());
    if (!correct) {
      erred.current = true;
      setStatus('wrong');
      sync(); // snap the piece back
      void record(false);
      return;
    }
    const m = playUci(chess.current, uci)!;
    setLastMove([m.from, m.to]);
    step.current++;
    setShapes([]);
    sync();
    if (step.current >= puzzle.moves.length || chess.current.isCheckmate()) {
      setStatus(erred.current ? 'failed' : 'solved');
      void record(!erred.current);
      return;
    }
    setStatus('playing');
    setTimeout(() => {
      const r = playUci(chess.current, puzzle.moves[step.current]);
      if (r) setLastMove([r.from, r.to]);
      step.current++;
      sync();
    }, 350);
  }

  function hint() {
    if (!puzzle) return;
    const m = puzzle.moves[step.current];
    if (!m) return;
    setShapes([{ orig: m.slice(0, 2) as DrawShape['orig'], brush: 'green' }]);
  }

  async function showSolution() {
    if (!puzzle) return;
    void record(false);
    setStatus('failed');
    while (step.current < puzzle.moves.length) {
      const m = playUci(chess.current, puzzle.moves[step.current]);
      if (m) setLastMove([m.from, m.to]);
      step.current++;
      sync();
      await new Promise((r) => setTimeout(r, 600));
    }
  }

  const turn = toColor(chess.current.turn());
  const done = status === 'solved' || status === 'failed';
  const userTurn = step.current % 2 === 1 && !done;

  return (
    <div class="screen">
      <header class="bar">
        <h1>{theme ? themeName(theme) : 'Smart tactics'}</h1>
        <span class="pill">⚡ {profile?.puzzleRating ?? '…'}</span>
      </header>
      <Board
        fen={fen}
        orientation={orientation}
        turnColor={turn}
        movableColor={userTurn ? orientation : undefined}
        dests={userTurn ? toDests(chess.current) : undefined}
        lastMove={lastMove}
        check={checkColor(chess.current)}
        shapes={shapes}
        coordinates={coords}
        onMove={onMove}
      />
      <div class="panel">
        {status === 'loading' && <p>Loading puzzles…</p>}
        {status === 'empty' && <p>No puzzles left for this theme. Try another.</p>}
        {status === 'playing' && <p class="prompt">{orientation === 'white' ? 'White' : 'Black'} to move. Find the best move.</p>}
        {status === 'wrong' && <p class="bad">Not the move. Try again, or show the solution.</p>}
        {status === 'solved' && <p class="good">Solved! {delta !== null && <b>{delta >= 0 ? `+${delta}` : delta}</b>}</p>}
        {status === 'failed' && <p class="bad">Puzzle failed {delta !== null && <b>{delta}</b>}. Play through it again to remember the idea.</p>}
        {puzzle && done && (
          <p class="muted small">
            Rated {puzzle.rating} · {puzzle.themes.filter((t) => t !== 'short' && t !== 'long' && t !== 'oneMove').map(themeName).join(', ')}
          </p>
        )}
        <div class="row">
          {!done && <button onClick={hint}>Hint</button>}
          {!done && <button onClick={showSolution}>Solution</button>}
          {done && <button class="primary" onClick={next}>Next puzzle →</button>}
        </div>
        <p class="muted small">
          This session: {session.solved} solved · {session.failed} missed
          {pack?.source === 'seed' && ' · (offline sample pack: full pack installs with the deployed app)'}
        </p>
      </div>
      <details class="panel">
        <summary>Train a specific theme</summary>
        <div class="chips">
          <button class={!theme ? 'chip on' : 'chip'} onClick={() => go('tactics')}>Smart mix</button>
          {CORE_THEMES.map((t) => (
            <button class={theme === t ? 'chip on' : 'chip'} onClick={() => go(`tactics/theme/${t}`)}>
              {themeName(t)}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
