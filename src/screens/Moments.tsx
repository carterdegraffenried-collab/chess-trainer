// Play → critical moments: replay the turning points of your own games
// against full-strength Stockfish and see if you can keep the advantage.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { addAttempt, getGame, getSettings, type Game } from '../lib/db';
import { engine } from '../lib/engine';
import { formatScore, winningChances } from '../lib/analysis';
import { checkColor, isPromotion, playUci, toColor, toDests } from '../lib/chessutil';
import { criticalMoments, replaySucceeded, type Moment } from '../lib/moments';
import { loadMoments, markMomentDone } from '../lib/coach';
import { go, useAsync } from '../lib/store';
import { fmtMoves } from './MyRepertoire';

/** How many of your moves a replay lasts. */
export const REPLAY_MOVES = 5;

const evalText = (cpYourView: number) => formatScore({ cp: cpYourView });
const fmtDate = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function MomentList() {
  const [d] = useAsync(() => loadMoments(15));
  if (!d) return null;
  if (!d.list.length) {
    return (
      <div class="panel">
        <h3>Replay your turning points</h3>
        <p class="small">Review some of your games first (Review tab). The trainer then picks the 3–5 moments per game where the result swung, so you can play them again against Stockfish.</p>
      </div>
    );
  }
  const total = d.list.reduce((n, g) => n + g.moments.length, 0);
  const done = d.list.reduce((n, g) => n + g.moments.filter((m) => d.done.includes(m.id)).length, 0);
  return (
    <>
      <h2>Replay your turning points</h2>
      <p class="pad small muted">
        Positions where your games swung. Play {REPLAY_MOVES} moves against full-strength Stockfish without letting the position slip. {done} of {total} solved.
      </p>
      {d.list.map(({ game, moments }) => (
        <div class="card">
          <div class="row-between">
            <b>vs {game.userColor === 'white' ? game.black : game.white}</b>
            <span class={`small ${game.result === 'win' ? 'good' : game.result === 'loss' ? 'bad' : 'muted'}`}>
              {game.result} · {fmtDate(game.date)}
            </span>
          </div>
          <div class="chips">
            {moments.map((m) => (
              <button
                class={`chip ${d.done.includes(m.id) ? 'on' : ''}`}
                onClick={() => go(`play/moment/${encodeURIComponent(game.id)}/${m.index}`)}
              >
                {d.done.includes(m.id) ? '✓ ' : ''}Move {m.moveNumber}
                {m.kind === 'missedPunish' ? ' 🎯' : ''}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p class="pad small muted">🎯 = your opponent had just made a mistake you didn’t punish.</p>
    </>
  );
}

type Phase = 'loading' | 'intro' | 'playing' | 'thinking' | 'judging' | 'done' | 'missing';

export function MomentReplay({ gameId, index }: { gameId: string; index: number }) {
  const [game, setGame] = useState<Game | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [result, setResult] = useState<{ ok: boolean; cp: number; text: string } | null>(null);
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [coords] = useAsync(async () => (await getSettings()).coordinates);
  const [, setTick] = useState(0);
  const chess = useRef(new Chess());
  const myMoves = useRef(0);
  const alive = useRef(true);
  const rerender = () => setTick((t) => t + 1);

  useEffect(() => {
    alive.current = true;
    void (async () => {
      const g = await getGame(gameId);
      const m = g ? criticalMoments(g).find((x) => x.index === index) ?? null : null;
      if (!alive.current) return;
      setGame(g ?? null);
      setMoment(m);
      if (!m) return setPhase('missing');
      chess.current = new Chess(m.fen);
      setPhase('intro');
    })();
    return () => {
      alive.current = false;
      engine.clearQueue();
    };
  }, [gameId, index]);

  function start() {
    if (!moment) return;
    chess.current = new Chess(moment.fen);
    myMoves.current = 0;
    setResult(null);
    setShapes([]);
    setLastMove(null);
    setPhase('playing');
  }

  async function judge() {
    if (!moment) return;
    const c = chess.current;
    setPhase('judging');
    let cp: number;
    if (c.isCheckmate()) cp = toColor(c.turn()) === moment.userColor ? -1000 : 1000;
    else if (c.isDraw()) cp = 0;
    else {
      const a = await engine.analyse(c.fen(), { depth: 14 });
      const sign = moment.userColor === 'white' ? 1 : -1;
      cp = a.mate !== undefined ? (a.mate * sign > 0 ? 1000 : -1000) : (a.cp ?? 0) * sign;
    }
    if (!alive.current) return;
    const ok = replaySucceeded(moment.targetCp, cp);
    const target = (winningChances({ cp: moment.targetCp }) + 1) / 2;
    const now = (winningChances({ cp }) + 1) / 2;
    const text = ok
      ? `Well played: ${evalText(cp)} now (the position was ${evalText(moment.targetCp)} before your game move).`
      : `Not quite: ${evalText(cp)} now, but the position was worth ${evalText(moment.targetCp)}. Your expected score dropped from ${Math.round(target * 100)}% to ${Math.round(now * 100)}%.`;
    setResult({ ok, cp, text });
    setPhase('done');
    await addAttempt({ kind: 'moment', ref: moment.id, themes: [], success: ok, at: Date.now() });
    if (ok) await markMomentDone(moment.id);
  }

  async function engineReply() {
    const c = chess.current;
    if (c.isGameOver() || myMoves.current >= REPLAY_MOVES) return void judge();
    setPhase('thinking');
    try {
      const a = await engine.analyse(c.fen(), { movetime: 800 });
      if (!alive.current) return;
      const m = playUci(c, a.bestmove);
      if (m) setLastMove([m.from, m.to]);
    } catch (e) {
      console.error(e);
    }
    rerender();
    if (c.isGameOver()) return void judge();
    setPhase('playing');
  }

  function onMove(orig: string, dest: string) {
    if (phase !== 'playing') return;
    let uci = orig + dest;
    if (isPromotion(chess.current, orig, dest)) uci += 'q';
    const m = playUci(chess.current, uci);
    if (!m) return rerender();
    myMoves.current++;
    setLastMove([m.from, m.to]);
    rerender();
    void engineReply();
  }

  function showPlan() {
    if (!moment) return;
    const c = new Chess(moment.fen);
    const best = c.move(moment.best);
    if (best) setShapes([{ orig: best.from as DrawShape['orig'], dest: best.to as DrawShape['orig'], brush: 'green' }]);
  }

  const back = <button class="back" onClick={() => go('play')}>‹</button>;
  if (phase === 'loading') return <div class="screen"><header class="bar">{back}<h1>Turning point</h1></header><p class="pad">Loading…</p></div>;
  if (phase === 'missing' || !moment || !game) {
    return (
      <div class="screen">
        <header class="bar">{back}<h1>Turning point</h1></header>
        <div class="panel"><p>This moment isn’t available any more. Re-review the game and try again.</p></div>
      </div>
    );
  }
  const c = chess.current;
  const userTurn = phase === 'playing' && toColor(c.turn()) === moment.userColor;
  const left = REPLAY_MOVES - myMoves.current;
  return (
    <div class="screen">
      <header class="bar">
        {back}
        <h1>Move {moment.moveNumber} vs {moment.opponent}</h1>
      </header>
      <Board
        fen={c.fen()}
        orientation={moment.userColor}
        turnColor={toColor(c.turn())}
        movableColor={userTurn ? moment.userColor : undefined}
        dests={userTurn ? toDests(c) : undefined}
        lastMove={lastMove}
        check={checkColor(c)}
        shapes={shapes}
        coordinates={coords ?? true}
        onMove={onMove}
      />
      <div class="panel">
        {phase === 'intro' && (
          <>
            <p class="prompt">
              {moment.kind === 'missedPunish'
                ? 'Your opponent had just gone wrong here, and the game swung back.'
                : 'This is where your game turned.'}{' '}
              You were {evalText(moment.targetCp)}. In the game you played <b>{moment.played}</b>.
            </p>
            <p class="small">
              Find a better plan and play {REPLAY_MOVES} moves against full-strength Stockfish.{' '}
              {winningChances({ cp: moment.targetCp }) > 0.15 ? 'Keep your advantage to pass.' : 'Hold the position (don’t let it get worse) to pass.'}
            </p>
            <div class="row">
              <button class="primary" onClick={start}>Start</button>
              <button onClick={showPlan}>Hint</button>
            </div>
          </>
        )}
        {(phase === 'playing' || phase === 'thinking') && (
          <p class="muted">{phase === 'thinking' ? 'Stockfish is thinking…' : `Your move · ${left} move${left > 1 ? 's' : ''} left`}</p>
        )}
        {phase === 'judging' && <p class="muted">Checking your position with the engine…</p>}
        {phase === 'done' && result && (
          <>
            <p class={result.ok ? 'good' : 'bad'}>{result.ok ? '✅ ' : '❌ '}{result.text}</p>
            <p class="why">
              Stockfish’s plan: <span class="mono">{fmtMoves(moment.bestLine, moment.index)}</span>. In the game you played {moment.played}.
            </p>
            <div class="row">
              <button class="primary" onClick={start}>Try again</button>
              <button onClick={() => go(`games/${encodeURIComponent(game.id)}`)}>See the game</button>
              <button onClick={() => go('play')}>More moments</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
