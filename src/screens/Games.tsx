import { useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { allGames, deleteMistakesForGame, getGame, getSettings, putGame, putMistake, type Game } from '../lib/db';
import { fetchChesscom, fetchLichess } from '../lib/importers';
import { analyseGame, positionsFromPgn } from '../lib/gameAnalysis';
import { engine } from '../lib/engine';
import { checkColor } from '../lib/chessutil';
import { go, useAsync } from '../lib/store';

const DEPTH = 12;

export async function analyseAndSave(g: Game, onProgress?: (d: number, t: number) => void) {
  const { analysis, mistakes } = await analyseGame(g, (fen) => engine.analyse(fen, { depth: DEPTH }), DEPTH, onProgress);
  await deleteMistakesForGame(g.id);
  for (const m of mistakes) await putMistake(m);
  await putGame({ ...g, analysis });
}

export function Games({ route }: { route: string[] }) {
  if (route[1]) return <GameReview id={route[1]} />;
  return <GameList />;
}

function GameList() {
  const [games, refresh] = useAsync(allGames);
  const [settings] = useAsync(getSettings);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function importGames() {
    if (!settings) return;
    setError('');
    if (!settings.chesscomUser && !settings.lichessUser) {
      setError('Add your Chess.com or Lichess username in Settings first.');
      return;
    }
    const existing = new Set((await allGames()).map((g) => g.id));
    let added = 0;
    try {
      if (settings.chesscomUser) {
        setBusy('Downloading Chess.com games…');
        for (const g of await fetchChesscom(settings.chesscomUser)) if (!existing.has(g.id)) (await putGame(g), added++);
      }
      if (settings.lichessUser) {
        setBusy('Downloading Lichess games…');
        for (const g of await fetchLichess(settings.lichessUser)) if (!existing.has(g.id)) (await putGame(g), added++);
      }
      setBusy(`Imported ${added} new game${added === 1 ? '' : 's'}.`);
    } catch (e) {
      setError(`${(e as Error).message}. You need a connection to import games.`);
      setBusy('');
    }
    refresh();
  }

  async function analyseNew() {
    const todo = (await allGames()).filter((g) => !g.analysis).slice(0, 10);
    for (let i = 0; i < todo.length; i++) {
      await analyseAndSave(todo[i], (d, t) => setBusy(`Analysing game ${i + 1} of ${todo.length}… ${Math.round((d / t) * 100)}%`));
    }
    setBusy(todo.length ? `Analysed ${todo.length} game${todo.length > 1 ? 's' : ''}. Your mistakes are ready to drill.` : 'All games are analysed.');
    refresh();
  }

  const unanalysed = games?.filter((g) => !g.analysis).length ?? 0;
  return (
    <div class="screen">
      <header class="bar">
        <h1>My games</h1>
      </header>
      <div class="panel">
        <p class="small muted">
          Import your recent games, then let Stockfish review them on your phone. Every mistake you make becomes a training
          position, and your profile updates.
        </p>
        <div class="row">
          <button class="primary" onClick={() => void importGames()} disabled={!!busy && !busy.startsWith('Imported') && !busy.startsWith('Analysed') && !busy.startsWith('All')}>
            Import games
          </button>
          <button onClick={() => void analyseNew()} disabled={!unanalysed}>
            Analyse {unanalysed ? `${Math.min(10, unanalysed)} new` : 'new'}
          </button>
          <button onClick={() => go('mistakes')}>Drill mistakes</button>
        </div>
        {busy && <p class="small">{busy}</p>}
        {error && <p class="bad small">{error}</p>}
      </div>
      {games?.length === 0 && <p class="pad muted">No games yet. Import some, or play the engine.</p>}
      {games?.map((g) => (
        <div class="card row-between" onClick={() => go(`games/${encodeURIComponent(g.id)}`)}>
          <div>
            <b>
              {g.white} vs {g.black}
            </b>
            <div class="muted small">
              {new Date(g.date).toLocaleDateString()} · {g.timeControl ?? ''} {g.opening ? `· ${g.opening}` : ''}
            </div>
          </div>
          <div class="right">
            <span class={`result ${g.result}`}>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : 'D'}</span>
            <div class="small muted">{g.analysis ? `${Math.round(g.analysis.accuracy)}%` : '—'}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

const JUDGE_ICON: Record<string, string> = { inaccuracy: '?!', mistake: '?', blunder: '??' };

function EvalGraph({ evals, ply, onPick }: { evals: number[]; ply: number; onPick: (p: number) => void }) {
  const w = 300;
  const h = 60;
  const x = (i: number) => (i / Math.max(1, evals.length - 1)) * w;
  const y = (cp: number) => h / 2 - (Math.max(-600, Math.min(600, cp)) / 600) * (h / 2);
  const path = evals.map((e, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(e).toFixed(1)}`).join(' ');
  return (
    <svg
      class="graph"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      onClick={(e) => {
        const r = (e.currentTarget as SVGElement).getBoundingClientRect();
        onPick(Math.round(((e.clientX - r.left) / r.width) * (evals.length - 1)));
      }}
    >
      <path d={`${path} L${w},${h / 2} L0,${h / 2} Z`} class="graph-fill" />
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} class="graph-mid" />
      <path d={path} class="graph-line" />
      <line x1={x(ply)} x2={x(ply)} y1="0" y2={h} class="graph-cursor" />
    </svg>
  );
}

function GameReview({ id }: { id: string }) {
  const [game, refresh] = useAsync(() => getGame(id), [id]);
  const [settings] = useAsync(getSettings);
  const [ply, setPly] = useState(0);
  const [progress, setProgress] = useState<string>('');
  if (!game) return <div class="screen pad">Loading…</div>;
  const positions = positionsFromPgn(game.pgn);
  const pos = positions[Math.min(ply, positions.length - 1)];
  const a = game.analysis;
  const c = new Chess(pos.fen);
  const shapes: DrawShape[] = [];
  const best = a?.best[ply];
  if (best && ply < positions.length - 1) {
    shapes.push({ orig: best.slice(0, 2) as DrawShape['orig'], dest: best.slice(2, 4) as DrawShape['orig'], brush: 'blue' });
  }
  const prevUci = pos.uci;
  const last: [string, string] | null = prevUci ? [prevUci.slice(0, 2), prevUci.slice(2, 4)] : null;
  const userKeyMoments = a
    ? a.judgements
        .map((j, i) => ({ j, i }))
        .filter(({ j, i }) => (j === 'mistake' || j === 'blunder') && positions[i - 1]?.fen.split(' ')[1] === game.userColor[0])
    : [];

  async function analyse() {
    if (!game) return;
    setProgress('Starting engine…');
    await analyseAndSave(game, (d, t) => setProgress(`Analysing… ${Math.round((d / t) * 100)}%`));
    setProgress('');
    refresh();
  }

  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go('games')}>‹</button>
        <h1>
          {game.white} vs {game.black}
        </h1>
      </header>
      <Board fen={pos.fen} orientation={game.userColor} lastMove={last} check={checkColor(c)} shapes={shapes} coordinates={settings?.coordinates ?? true} />
      {a && <EvalGraph evals={a.evals} ply={ply} onPick={setPly} />}
      <div class="panel">
        <div class="row">
          <button onClick={() => setPly(0)}>⏮</button>
          <button onClick={() => setPly(Math.max(0, ply - 1))}>◀</button>
          <button class="primary" onClick={() => setPly(Math.min(positions.length - 1, ply + 1))}>▶</button>
          <button onClick={() => setPly(positions.length - 1)}>⏭</button>
        </div>
        <p class="mono small moves">
          {positions.slice(1).map((p, i) => {
            const j = a?.judgements[i + 1];
            return (
              <span class={`${i + 1 === ply ? 'cur' : ''} ${j ?? ''}`} onClick={() => setPly(i + 1)}>
                {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
                {p.san}
                {j && JUDGE_ICON[j] ? JUDGE_ICON[j] : ''}{' '}
              </span>
            );
          })}
        </p>
        {!a && (
          <button class="primary" onClick={() => void analyse()} disabled={!!progress}>
            {progress || 'Analyse with Stockfish'}
          </button>
        )}
        {a && (
          <>
            <p>
              Your accuracy: <b>{Math.round(a.accuracy)}%</b> · {a.counts.inaccuracy} inaccuracies · {a.counts.mistake} mistakes ·{' '}
              {a.counts.blunder} blunders
            </p>
            {userKeyMoments.length > 0 && (
              <div class="chips">
                {userKeyMoments.map(({ j, i }) => (
                  <button class="chip" onClick={() => setPly(i)}>
                    Move {Math.ceil(i / 2)} {JUDGE_ICON[j!]}
                  </button>
                ))}
              </div>
            )}
            <p class="muted small">Blue arrow = engine’s best move in this position.</p>
          </>
        )}
        {game.url && (
          <p class="small">
            <a href={game.url} target="_blank" rel="noreferrer">
              Open original game
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
