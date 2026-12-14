import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { GAME_FILTERS, reviewGames, type GameFilter, deleteMistakesForGame, getGame, getSettings, kvGet, putGame, putMistake, saveSettings, type Game, type Judgement } from '../lib/db';
import { analyseGame, positionsFromPgn } from '../lib/gameAnalysis';
import { engine, type Score } from '../lib/engine';
import { checkColor, playUci, pvToSan } from '../lib/chessutil';
import { winningChances, formatScore } from '../lib/analysis';
import { explain } from '../lib/explain';
import { importAllGames, syncRatings } from '../lib/sync';
import { go, useAsync } from '../lib/store';
import { moveTimes } from '../lib/clocks';
import { criticalMoments } from '../lib/moments';
import { LineChart, SERIES_OPP, SERIES_YOU, clockText } from '../components/LineChart';
import { PatternsPage, TimePage } from './Insights';

const DEPTH = 12;

export async function analyseAndSave(g: Game, onProgress?: (d: number, t: number) => void) {
  const { analysis, mistakes } = await analyseGame(g, (fen) => engine.analyse(fen, { depth: DEPTH }), DEPTH, onProgress);
  await deleteMistakesForGame(g.id);
  for (const m of mistakes) await putMistake(m);
  await putGame({ ...g, analysis });
}

export const REVIEW_COUNTS = [10, 25, 50, 100];

/**
 * Makes sure your `n` most recent games are reviewed (newest first). Each game
 * is saved as soon as it's done, so stopping and starting again picks up where
 * it left off. Keeps the screen awake while it runs where the phone allows it.
 */
export async function analyseRecent(n: number, onProgress: (msg: string) => void, shouldStop: () => boolean = () => false) {
  const todo = (await reviewGames()).slice(0, n).filter((g) => !g.analysis);
  let lock: { release: () => Promise<void> } | null = null;
  try {
    lock = (await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')) ?? null;
  } catch {
    lock = null;
  }
  let done = 0;
  try {
    for (let i = 0; i < todo.length; i++) {
      if (shouldStop()) break;
      await analyseAndSave(todo[i], (d, t) =>
        onProgress(`Reviewing game ${i + 1} of ${todo.length}… ${Math.round((d / t) * 100)}%  (keep the app open)`),
      );
      done++;
    }
  } finally {
    await lock?.release().catch(() => undefined);
  }
  return done;
}

export const JUDGE: Record<Judgement, { icon: string; label: string }> = {
  best: { icon: '★', label: 'Best' },
  good: { icon: '✓', label: 'Good' },
  inaccuracy: { icon: '?!', label: 'Inaccuracy' },
  mistake: { icon: '?', label: 'Mistake' },
  blunder: { icon: '??', label: 'Blunder' },
};

export function Games({ route }: { route: string[] }) {
  if (route[1] === 'patterns') return <PatternsPage />;
  if (route[1] === 'time') return <TimePage />;
  if (route[1]) return <GameReview id={route[1]} />;
  return <GameList />;
}

function GameList() {
  const [settings, refreshSettings] = useAsync(getSettings);
  const [games, refresh] = useAsync(reviewGames, [settings?.gameFilter]);
  const [lastSync] = useAsync(() => kvGet<number>('lastSync', 0));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [shown, setShown] = useState(40);
  const [count, setCount] = useState<number | null>(null);
  const stop = useRef(false);
  const reviewCount = count ?? settings?.reviewCount ?? 10;

  async function sync() {
    if (!settings) return;
    setError('');
    if (!settings.chesscomUser && !settings.lichessUser) {
      setError('Add your Chess.com or Lichess username first.');
      return;
    }
    try {
      setBusy('Checking your rating…');
      await syncRatings();
      const added = await importAllGames(setBusy);
      refresh();
      setBusy(`Imported ${added} new game${added === 1 ? '' : 's'}. Reviewing your latest games…`);
      stop.current = false;
      const n = await analyseRecent(reviewCount, setBusy, () => stop.current);
      setBusy(n ? `Done. ${added} new games, ${n} reviewed. Tap any game to see its review.` : `Done. ${added} new games.`);
    } catch (e) {
      setError(`${(e as Error).message}. Importing needs an internet connection.`);
      setBusy('');
    }
    refresh();
  }

  async function chooseFilter(f: GameFilter) {
    if (settings) await saveSettings({ ...settings, gameFilter: f });
    refreshSettings();
  }

  async function chooseCount(n: number) {
    setCount(n);
    if (settings) await saveSettings({ ...settings, reviewCount: n });
  }

  async function reviewRecent() {
    stop.current = false;
    setBusy('Starting engine…');
    const n = await analyseRecent(reviewCount, (m) => {
      setBusy(m);
    }, () => stop.current);
    setBusy(stop.current ? `Paused after ${n} game${n === 1 ? '' : 's'}. Tap Review again to continue.` : n ? `Reviewed ${n} games.` : `Your last ${reviewCount} games are all reviewed.`);
    refresh();
  }

  const running = !!busy && /…/.test(busy);
  const pendingRecent = games?.slice(0, reviewCount).filter((g) => !g.analysis).length ?? 0;
  const noAccount = settings && !settings.chesscomUser && !settings.lichessUser;
  return (
    <div class="screen">
      <header class="bar">
        <h1>Review</h1>
        {games && <span class="pill">{games.length} games</span>}
      </header>
      {noAccount ? (
        <div class="panel">
          <h3>Connect your account</h3>
          <p class="small muted">Enter your username to import every game you’ve played. Only public game data is read.</p>
          <button class="primary" onClick={() => go('settings')}>Add username</button>
        </div>
      ) : (
        <div class="panel">
          <div class="row-between">
            <div>
              <b>{settings?.chesscomUser || settings?.lichessUser}</b>
              <div class="muted small">{lastSync ? `Last synced ${new Date(lastSync).toLocaleString()}` : 'Not synced yet'}</div>
            </div>
            <button class="primary" disabled={running} onClick={() => void sync()}>
              {running ? 'Working…' : 'Sync games'}
            </button>
          </div>
          {busy && <p class="small">{busy}</p>}
          {error && <p class="bad small">{error}</p>}
          <div class="review-count">
            <span class="small muted">Review my most recent</span>
            <div class="seg four">
              {REVIEW_COUNTS.map((n) => (
                <button class={reviewCount === n ? 'on' : ''} disabled={running} onClick={() => void chooseCount(n)}>
                  {n}
                </button>
              ))}
            </div>
            {running ? (
              <button class="wide" onClick={() => (stop.current = true)}>
                Stop after this game
              </button>
            ) : (
              <button class="primary wide" disabled={!pendingRecent} onClick={() => void reviewRecent()}>
                {pendingRecent ? `Review ${pendingRecent} game${pendingRecent === 1 ? '' : 's'}` : `Last ${reviewCount} games all reviewed ✓`}
              </button>
            )}
            {pendingRecent >= 25 && !running && (
              <p class="small muted">Takes roughly {Math.max(1, Math.round(pendingRecent * 0.4))} min on a phone. Keep the app open; you can stop and resume any time.</p>
            )}
          </div>
        </div>
      )}
      <div class="insight-links">
        <div class="card row-between" onClick={() => go('games/patterns')}>
          <div>
            <b>Mistake patterns</b>
            <div class="small muted">Your recurring errors</div>
          </div>
          <span>›</span>
        </div>
        <div class="card row-between" onClick={() => go('games/time')}>
          <div>
            <b>Time use</b>
            <div class="small muted">How you spend your clock</div>
          </div>
          <span>›</span>
        </div>
      </div>
      <div class="panel">
        <span class="small muted">Games used for reviews, tips and your profile</span>
        <div class="seg three">
          {GAME_FILTERS.map((f) => (
            <button class={settings?.gameFilter === f.id ? 'on' : ''} disabled={running} onClick={() => void chooseFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div class="list">
        {games?.length === 0 && <p class="pad muted">No games match this filter yet.</p>}
        {games?.slice(0, shown).map((g) => {
          const opp = g.userColor === 'white' ? g.black : g.white;
          return (
            <div class="game-row" onClick={() => go(`games/${encodeURIComponent(g.id)}`)}>
              <span class={`result ${g.result}`}>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : '½'}</span>
              <div class="grow">
                <div>
                  <span class={`dot ${g.userColor === 'white' ? 'black' : 'white'}`} /> <b>{opp}</b>
                  {g.opponentRating ? <span class="muted"> ({g.opponentRating})</span> : null}
                </div>
                <div class="muted small ellipsis">
                  {new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  {g.opening ? ` · ${g.opening}` : ''}
                </div>
              </div>
              <div class="right small">{g.analysis ? <b>{Math.round(g.analysis.accuracy)}%</b> : <span class="muted">—</span>}</div>
            </div>
          );
        })}
        {games && games.length > shown && (
          <button class="link pad" onClick={() => setShown(shown + 100)}>
            Show more ({games.length - shown})
          </button>
        )}
      </div>
    </div>
  );
}

const pct = (s: Score) => 50 + 50 * winningChances(s);

function PlayerBar({ name, rating, color, accuracy }: { name: string; rating?: number; color: 'white' | 'black'; accuracy?: number }) {
  return (
    <div class="player-bar">
      <span class={`dot ${color}`} />
      <b>{name}</b>
      {rating ? <span class="muted">({rating})</span> : null}
      <span class="grow" />
      {accuracy !== undefined && <span class="acc">{Math.round(accuracy)}%</span>}
    </div>
  );
}

function Summary({ game }: { game: Game }) {
  const s = game.analysis?.sides;
  if (!s) return null;
  const rows: Judgement[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
  return (
    <div class="panel summary">
      <div class="summary-grid">
        <span />
        <b class="center">{game.white}</b>
        <b class="center">{game.black}</b>
        <span class="muted">Accuracy</span>
        <b class="center big">{Math.round(s.white.accuracy)}</b>
        <b class="center big">{Math.round(s.black.accuracy)}</b>
        {rows.map((r) => (
          <>
            <span class="j-label">
              <span class={`badge ${r}`}>{JUDGE[r].icon}</span> {JUDGE[r].label}
            </span>
            <span class="center">{s.white.counts[r]}</span>
            <span class="center">{s.black.counts[r]}</span>
          </>
        ))}
      </div>
    </div>
  );
}

interface LineView {
  fen: string;
  ucis: string[];
  idx: number;
}

function GameReview({ id }: { id: string }) {
  const [game, refresh] = useAsync(() => getGame(id), [id]);
  const [settings] = useAsync(getSettings);
  const [ply, setPly] = useState(0);
  const [progress, setProgress] = useState('');
  const [line, setLine] = useState<LineView | null>(null);

  useEffect(() => setLine(null), [ply]);

  if (!game) return <div class="screen pad">Loading…</div>;
  const positions = positionsFromPgn(game.pgn);
  const last = positions.length - 1;
  const a = game.analysis;
  const userColor = game.userColor;
  const oppColor = userColor === 'white' ? 'black' : 'white';
  const name = (c: 'white' | 'black') => (c === 'white' ? game.white : game.black);
  const rating = (c: 'white' | 'black') => (c === userColor ? game.userRating : game.opponentRating);
  const times = moveTimes(game.pgn, game.timeControl, last);
  const timeAt = times ? new Map(times.map((t) => [t.ply, t])) : null;
  let moments: ReturnType<typeof criticalMoments> = [];
  try {
    moments = a ? criticalMoments(game) : [];
  } catch {
    moments = [];
  }

  // What's on the board: the game position, or a best-line being explored.
  let fen = positions[ply].fen;
  let lastMove: [string, string] | null = positions[ply].uci ? [positions[ply].uci!.slice(0, 2), positions[ply].uci!.slice(2, 4)] : null;
  if (line) {
    const c = new Chess(line.fen);
    lastMove = null;
    for (const u of line.ucis.slice(0, line.idx)) {
      const m = playUci(c, u);
      if (m) lastMove = [m.from, m.to];
    }
    fen = c.fen();
  }
  const board = new Chess(fen);

  const j = a?.judgements[ply] ?? null;
  const bad = j === 'inaccuracy' || j === 'mistake' || j === 'blunder';
  const shapes: DrawShape[] = [];
  if (!line && a && ply > 0 && bad && a.best[ply - 1]) {
    const b = a.best[ply - 1];
    shapes.push({ orig: b.slice(0, 2) as DrawShape['orig'], dest: b.slice(2, 4) as DrawShape['orig'], brush: 'green' });
  }
  const score: Score | undefined = a?.scores?.[ply] ?? (a ? { cp: a.evals[ply] } : undefined);

  async function analyse() {
    if (!game) return;
    setProgress('Starting engine…');
    await analyseAndSave(game, (d, t) => setProgress(`Reviewing… ${Math.round((d / t) * 100)}%`));
    setProgress('');
    refresh();
  }

  function clockLine() {
    const t = timeAt?.get(ply);
    if (!t) return null;
    return (
      <p class="small muted">
        ⏱ {t.spent < 10 ? t.spent.toFixed(1) : Math.round(t.spent)}s on this move · {clockText(t.left)} left
        {t.spent < 5 && t.left > 60 && a?.judgements[ply] && ['mistake', 'blunder'].includes(a.judgements[ply]!) ? ' · played too fast' : ''}
      </p>
    );
  }

  function coach() {
    if (!a) return null;
    if (ply === 0) return <p>Step through the game with ▶, or tap a move. Coloured moves are where the game turned.</p>;
    const san = positions[ply].san;
    const mover = positions[ply - 1].fen.split(' ')[1] === 'w' ? 'white' : 'black';
    const who = mover === userColor ? 'You' : name(mover);
    if (!j) return null;
    if (!bad) {
      return (
        <p>
          <span class={`badge ${j}`}>{JUDGE[j].icon}</span> <b>{san}</b> is {j === 'best' ? 'the best move' : 'a good move'}.
          {score && <span class="muted"> Eval {formatScore(score)}.</span>}
        </p>
      );
    }
    const before = a.scores?.[ply - 1];
    const after = a.scores?.[ply];
    const bestUci = a.best[ply - 1];
    const bestSan = bestUci ? pvToSan(positions[ply - 1].fen, [bestUci])[0] : '';
    const ex =
      before && after && a.pvs
        ? explain({ fen: positions[ply - 1].fen, played: positions[ply].uci!, best: bestUci, bestPv: a.pvs[ply - 1], replyPv: a.pvs[ply], before, after })
        : null;
    return (
      <>
        <p>
          <span class={`badge ${j}`}>{JUDGE[j].icon}</span> <b>{san}</b> is {j === 'inaccuracy' ? 'an' : 'a'} {j}
          {who === 'You' ? '' : ` by ${who}`}. Best was <b class="good-text">{bestSan}</b>.
        </p>
        {ex ? (
          <>
            {ex.yours.map((t) => (
              <p class="why">❌ {t}</p>
            ))}
            {ex.better.map((t) => (
              <p class="why">✅ {t}</p>
            ))}
          </>
        ) : (
          <p class="muted small">Re-run the review to get a full explanation for this move.</p>
        )}
        {a.pvs?.[ply - 1]?.length ? (
          <button onClick={() => setLine({ fen: positions[ply - 1].fen, ucis: a.pvs![ply - 1], idx: 1 })}>▶ Show best line</button>
        ) : null}
      </>
    );
  }

  const rows: number[] = [];
  for (let i = 1; i <= last; i += 2) rows.push(i);

  return (
    <div class="screen review">
      <header class="bar">
        <button class="back" onClick={() => go('games')}>‹</button>
        <h1>Game review</h1>
        <span class={`result ${game.result}`}>{game.result === 'win' ? 'Won' : game.result === 'loss' ? 'Lost' : 'Draw'}</span>
      </header>
      <PlayerBar name={name(oppColor)} rating={rating(oppColor)} color={oppColor} accuracy={a?.sides?.[oppColor].accuracy} />
      <Board
        fen={fen}
        orientation={userColor}
        lastMove={lastMove}
        check={checkColor(board)}
        shapes={shapes}
        coordinates={settings?.coordinates ?? true}
        evalPct={score && !line ? pct(score) : a ? 50 : null}
      />
      <PlayerBar name={name(userColor)} rating={rating(userColor)} color={userColor} accuracy={a?.sides?.[userColor].accuracy} />

      <div class="panel coach">
        {!a && (
          <>
            <p>Let Stockfish review this game: it rates every move and explains your mistakes.</p>
            <button class="primary" onClick={() => void analyse()} disabled={!!progress}>
              {progress || 'Start review'}
            </button>
          </>
        )}
        {line ? (
          <>
            <p>
              Best line: <span class="mono">{pvToSan(line.fen, line.ucis, 8).map((m, i) => (i < line.idx ? <b>{m} </b> : <span class="muted">{m} </span>))}</span>
            </p>
            <div class="row">
              <button onClick={() => setLine({ ...line, idx: Math.max(0, line.idx - 1) })}>◀</button>
              <button class="primary" onClick={() => setLine({ ...line, idx: Math.min(line.ucis.length, line.idx + 1) })}>▶</button>
              <button onClick={() => setLine(null)}>Back to game</button>
            </div>
          </>
        ) : (
          <>
            {coach()}
            {clockLine()}
          </>
        )}
      </div>

      <div class="nav-row">
        <button onClick={() => setPly(0)}>⏮</button>
        <button onClick={() => setPly(Math.max(0, ply - 1))}>◀</button>
        <button class="primary" onClick={() => setPly(Math.min(last, ply + 1))}>▶</button>
        <button onClick={() => setPly(last)}>⏭</button>
      </div>

      {moments.length > 0 && (
        <div class="panel">
          <h3>Turning points</h3>
          <p class="small muted">Where this game swung. Jump there, or replay it against Stockfish.</p>
          {moments.map((m) => (
            <div class="row-between moment-row">
              <button class="link" onClick={() => setPly(m.index + 1)}>
                Move {m.moveNumber}: {m.played}{' '}
                <span class="muted">(best {m.best})</span>
              </button>
              <button class="chip" onClick={() => go(`play/moment/${encodeURIComponent(game.id)}/${m.index}`)}>
                Replay
              </button>
            </div>
          ))}
        </div>
      )}

      {times && times.length > 4 && (
        <div class="panel">
          <h3>Clock</h3>
          <LineChart
            label="Clock left after each move for you and your opponent"
            series={[
              { name: 'You', color: SERIES_YOU, points: times.filter((t) => t.white === (userColor === 'white')).map((t) => ({ x: Math.ceil(t.ply / 2), y: t.left })) },
              { name: 'Opponent', color: SERIES_OPP, points: times.filter((t) => t.white !== (userColor === 'white')).map((t) => ({ x: Math.ceil(t.ply / 2), y: t.left })) },
            ]}
            yMax={times[0].left + times[0].spent}
            yFormat={clockText}
            xLabel={(x) => `Move ${x}`}
            onPick={(x) => setPly(Math.min(last, 2 * x - (userColor === 'white' ? 1 : 0)))}
          />
        </div>
      )}

      {a && <Summary game={game} />}

      <div class="panel move-table">
        {rows.map((i) => {
          const cell = (k: number) => {
            if (k > last) return <span />;
            const jj = a?.judgements[k];
            return (
              <span class={`mv ${k === ply ? 'cur' : ''} ${jj ?? ''}`} onClick={() => setPly(k)}>
                {positions[k].san}
                {jj && jj !== 'best' && jj !== 'good' ? <span class={`badge small ${jj}`}>{JUDGE[jj].icon}</span> : null}
              </span>
            );
          };
          return (
            <div class="mt-row">
              <span class="muted">{(i + 1) / 2}.</span>
              {cell(i)}
              {cell(i + 1)}
            </div>
          );
        })}
      </div>
      {game.url && (
        <p class="pad small">
          <a href={game.url} target="_blank" rel="noreferrer">
            Open original game
          </a>
        </p>
      )}
    </div>
  );
}
