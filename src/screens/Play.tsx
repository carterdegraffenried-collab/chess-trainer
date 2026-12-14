import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { ENDGAMES, type EndgameDrill } from '../data/endgames';
import { addAttempt, getSettings, kvGet, kvSet, putGame, saveSettings } from '../lib/db';
import { engine, LEVELS } from '../lib/engine';
import { checkColor, isPromotion, opposite, playUci, toColor, toDests, type Color } from '../lib/chessutil';
import { go, useAsync } from '../lib/store';

export function Play({ route }: { route: string[] }) {
  const [, mode, arg] = route;
  if (mode === 'game') return <Game key={route.join('/')} color={arg === 'black' ? 'black' : 'white'} />;
  if (mode === 'endgame') {
    const drill = ENDGAMES.find((e) => e.id === arg);
    if (drill) return <Game key={drill.id} color={toColor(drill.fen.split(' ')[1] as 'w' | 'b')} drill={drill} />;
  }
  return <PlaySetup />;
}

function PlaySetup() {
  const [settings, refresh] = useAsync(getSettings);
  const [done] = useAsync(() => kvGet<string[]>('endgamesDone', []));
  if (!settings) return null;
  const setLevel = async (lvl: number) => {
    await saveSettings({ ...settings, engineLevel: lvl });
    refresh();
  };
  const lv = LEVELS[settings.engineLevel - 1];
  return (
    <div class="screen">
      <header class="bar">
        <h1>Play</h1>
      </header>
      <div class="panel">
        <h3>Play Stockfish</h3>
        <label class="small muted">
          Strength: level {lv.level} ({lv.elo === 'max' ? 'full strength' : `roughly ${lv.elo}`})
        </label>
        <input
          type="range"
          min={1}
          max={10}
          value={settings.engineLevel}
          onInput={(e) => void setLevel(Number((e.target as HTMLInputElement).value))}
        />
        <div class="row">
          <button class="primary" onClick={() => go('play/game/white')}>Play White</button>
          <button class="primary" onClick={() => go('play/game/black')}>Play Black</button>
          <button onClick={() => go(`play/game/${Math.random() < 0.5 ? 'white' : 'black'}`)}>Random</button>
        </div>
      </div>
      <h2>Endgame drills</h2>
      <p class="muted small pad">Essential endgames you must know, against the engine at full strength.</p>
      {ENDGAMES.map((e) => (
        <div class="card row-between" onClick={() => go(`play/endgame/${e.id}`)}>
          <div>
            <b>{e.name}</b>
            <div class="muted small">
              {e.goal === 'win' ? 'Win it' : 'Hold the draw'} · {e.level}
            </div>
          </div>
          <span>{done?.includes(e.id) ? '✅' : '›'}</span>
        </div>
      ))}
    </div>
  );
}

function Game({ color, drill }: { color: Color; drill?: EndgameDrill }) {
  const chess = useRef(new Chess(drill?.fen));
  const [, setTick] = useState(0);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [orientation, setOrientation] = useState<Color>(color);
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [settings] = useAsync(getSettings);
  const userMoves = useRef(0);
  const finished = useRef(false);

  const rerender = () => setTick((t) => t + 1);

  useEffect(() => {
    if (settings && toColor(chess.current.turn()) !== color) void engineMove();
    return () => engine.clearQueue();
  }, [!!settings]);

  async function engineMove() {
    if (!settings || chess.current.isGameOver()) return;
    setThinking(true);
    const lv = drill ? LEVELS[9] : LEVELS[settings.engineLevel - 1];
    try {
      const a = await engine.analyse(chess.current.fen(), { skill: lv.skill, depth: lv.depth, movetime: lv.movetime });
      const m = playUci(chess.current, a.bestmove);
      if (m) setLastMove([m.from, m.to]);
    } catch (e) {
      console.error(e);
    }
    setThinking(false);
    rerender();
    checkEnd();
  }

  async function end(text: string, score: 'win' | 'loss' | 'draw') {
    if (finished.current) return;
    finished.current = true;
    setResult(text);
    if (drill) {
      const success = drill.goal === 'win' ? score === 'win' : score !== 'loss';
      await addAttempt({ kind: 'endgame', ref: drill.id, themes: ['endgame'], success, at: Date.now() });
      if (success) {
        const done = await kvGet<string[]>('endgamesDone', []);
        if (!done.includes(drill.id)) await kvSet('endgamesDone', [...done, drill.id]);
      }
      setResult(`${text} ${success ? '✅ Drill complete!' : '❌ Try again.'}`);
      return;
    }
    if (chess.current.history().length < 4) return;
    const id = `app:${Date.now()}`;
    const lv = LEVELS[(settings?.engineLevel ?? 4) - 1];
    chess.current.setHeader('White', color === 'white' ? 'You' : `Stockfish L${lv.level}`);
    chess.current.setHeader('Black', color === 'black' ? 'You' : `Stockfish L${lv.level}`);
    await putGame({
      id,
      source: 'app',
      pgn: chess.current.pgn(),
      white: color === 'white' ? 'You' : `Stockfish L${lv.level}`,
      black: color === 'black' ? 'You' : `Stockfish L${lv.level}`,
      userColor: color,
      result: score,
      date: Date.now(),
      timeControl: 'untimed',
    });
    setSavedId(id);
  }

  function checkEnd() {
    const c = chess.current;
    if (c.isCheckmate()) {
      const userWon = toColor(c.turn()) !== color;
      void end(userWon ? 'Checkmate, you win!' : 'Checkmate, Stockfish wins.', userWon ? 'win' : 'loss');
    } else if (c.isDraw() || c.isStalemate()) {
      void end(c.isStalemate() ? 'Stalemate, draw.' : 'Draw.', 'draw');
    } else if (drill?.goal === 'draw' && drill.surviveMoves && userMoves.current >= drill.surviveMoves) {
      void end(`You held for ${drill.surviveMoves} moves.`, 'draw');
    }
  }

  function onMove(orig: string, dest: string) {
    let uci = orig + dest;
    if (isPromotion(chess.current, orig, dest)) uci += 'q';
    const m = playUci(chess.current, uci);
    if (!m) return rerender();
    userMoves.current++;
    setLastMove([m.from, m.to]);
    rerender();
    checkEnd();
    if (!finished.current) void engineMove();
  }

  function retry() {
    chess.current = new Chess(drill?.fen);
    finished.current = false;
    userMoves.current = 0;
    setResult(null);
    setLastMove(null);
    rerender();
    if (toColor(chess.current.turn()) !== color) void engineMove();
  }

  function takeback() {
    if (thinking || finished.current) return;
    chess.current.undo();
    if (toColor(chess.current.turn()) !== color) chess.current.undo();
    userMoves.current = Math.max(0, userMoves.current - 1);
    setLastMove(null);
    rerender();
  }

  const c = chess.current;
  const userTurn = !result && !thinking && toColor(c.turn()) === color;
  const history = c.history();

  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go('play')}>‹</button>
        <h1>{drill ? drill.name : `vs Stockfish L${settings?.engineLevel ?? ''}`}</h1>
      </header>
      <Board
        fen={c.fen()}
        orientation={orientation}
        turnColor={toColor(c.turn())}
        movableColor={userTurn ? color : undefined}
        dests={userTurn ? toDests(c) : undefined}
        lastMove={lastMove}
        check={checkColor(c)}
        coordinates={settings?.coordinates ?? true}
        onMove={onMove}
      />
      <div class="panel">
        {drill && !result && (
          <>
            <p>{drill.explain}</p>
            <details>
              <summary>Tips</summary>
              <ul>
                {drill.tips.map((t) => (
                  <li>{t}</li>
                ))}
              </ul>
            </details>
          </>
        )}
        {thinking && <p class="muted">Stockfish is thinking…</p>}
        {result && <p class="prompt">{result}</p>}
        {!drill && (
          <p class="mono small moves">
            {history.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m} ` : `${m} `))}
          </p>
        )}
        <div class="row">
          {!result && <button onClick={takeback}>↶ Take back</button>}
          <button onClick={() => setOrientation(opposite(orientation))}>⇅ Flip</button>
          {!result && !drill && <button onClick={() => void end('You resigned.', 'loss')}>Resign</button>}
          {result && drill && <button class="primary" onClick={retry}>Retry</button>}
          {savedId && (
            <button class="primary" onClick={() => go(`games/${encodeURIComponent(savedId)}`)}>
              Review this game
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
