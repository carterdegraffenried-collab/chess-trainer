// Drill positions from your own games where you went wrong.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { addAttempt, getSettings, putMistake, type Mistake } from '../lib/db';
import { checkColor, isPromotion, playUci, toColor, toDests } from '../lib/chessutil';
import { review, isDue } from '../lib/srs';
import { engine } from '../lib/engine';
import { winningChances } from '../lib/analysis';
import { MOTIF_NAMES, MOTIF_THEMES } from '../lib/themes';
import { go, reviewMistakes } from '../lib/store';
import { loadPatterns } from '../lib/coach';
import { PATTERNS } from '../lib/patterns';

type Status = 'loading' | 'empty' | 'playing' | 'checking' | 'right' | 'wrong';

export function Mistakes({ pattern }: { pattern?: string }) {
  const def = pattern ? PATTERNS[pattern] : undefined;
  const [queue, setQueue] = useState<Mistake[]>([]);
  const [cur, setCur] = useState<Mistake | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [msg, setMsg] = useState('');
  const [coords, setCoords] = useState(true);
  const [, setTick] = useState(0);
  const chess = useRef(new Chess());
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);

  useEffect(() => {
    void (async () => {
      setCoords((await getSettings()).coordinates);
      let all = await reviewMistakes();
      let due: Mistake[];
      if (def) {
        // Pattern drill: every position with this habit, due ones first.
        const stat = (await loadPatterns()).stats.find((s) => s.def.id === def.id);
        const ids = new Set(stat?.mistakeIds ?? []);
        all = all.filter((m) => ids.has(m.id));
        due = all.sort((a, b) => Number(isDue(b.card)) - Number(isDue(a.card)) || b.loss - a.loss).slice(0, 20);
      } else {
        due = all.filter((m) => isDue(m.card)).sort((a, b) => b.loss - a.loss);
      }
      setQueue(due);
      load(due[0] ?? null);
    })();
  }, []);

  function load(m: Mistake | null) {
    setCur(m);
    setMsg('');
    setLastMove(null);
    if (!m) {
      setStatus('empty');
      return;
    }
    chess.current = new Chess(m.fen);
    setStatus('playing');
    setTick((t) => t + 1);
  }

  async function finish(success: boolean, text: string) {
    if (!cur) return;
    setMsg(text);
    setStatus(success ? 'right' : 'wrong');
    const updated = { ...cur, card: review(cur.card, success ? 5 : 1) };
    await putMistake(updated);
    await addAttempt({
      kind: 'mistake',
      ref: cur.id,
      themes: cur.motifs.flatMap((m) => MOTIF_THEMES[m] ?? []),
      success,
      at: Date.now(),
    });
  }

  async function onMove(orig: string, dest: string) {
    if (!cur || status !== 'playing') return;
    let uci = orig + dest;
    if (isPromotion(chess.current, orig, dest)) uci += cur.best.startsWith(uci) ? cur.best[4] : 'q';
    const m = playUci(chess.current, uci);
    if (!m) return;
    setLastMove([m.from, m.to]);
    setTick((t) => t + 1);
    if (uci === cur.best) {
      await finish(true, `Yes! ${cur.bestSan} is best. Line: ${cur.pv.join(' ')}`);
      return;
    }
    if (chess.current.isCheckmate()) {
      await finish(true, `Checkmate, that works too!`);
      return;
    }
    // Different move from the engine's first choice: check whether it's about as good.
    setStatus('checking');
    try {
      const fenBefore = cur.fen;
      const moverWhite = fenBefore.split(' ')[1] === 'w';
      const [best, mine] = await Promise.all([
        engine.analyse(fenBefore, { depth: 12 }),
        engine.analyse(chess.current.fen(), { depth: 12 }),
      ]);
      const sign = moverWhite ? 1 : -1;
      const loss = (winningChances(best) - winningChances(mine)) * sign;
      if (loss < 0.05) await finish(true, `Good, ${m.san} is about as strong as ${cur.bestSan}.`);
      else await finish(false, `${m.san} isn't it. Best was ${cur.bestSan} (${cur.pv.join(' ')}). In the game you played ${cur.playedSan}.`);
    } catch {
      await finish(false, `Best was ${cur.bestSan}. In the game you played ${cur.playedSan}.`);
    }
  }

  function showBest() {
    if (!cur) return;
    const m = playUci(chess.current, cur.best);
    if (m) setLastMove([m.from, m.to]);
    void finish(false, `Best was ${cur.bestSan}: ${cur.pv.join(' ')}. In the game you played ${cur.playedSan}.`);
  }

  function nextOne() {
    const rest = queue.filter((q) => q.id !== cur?.id);
    setQueue(rest);
    load(rest[0] ?? null);
  }

  const orientation = cur ? toColor(cur.fen.split(' ')[1] as 'w' | 'b') : 'white';
  const done = status === 'right' || status === 'wrong';

  return (
    <div class="screen">
      <header class="bar">
        {def && <button class="back" onClick={() => go('games/patterns')}>‹</button>}
        <h1>{def ? def.name : 'Your mistakes'}</h1>
        <span class="pill">{queue.length} {def ? 'left' : 'due'}</span>
      </header>
      {def && status === 'playing' && <p class="pad small muted">{def.advice}</p>}
      <Board
        fen={chess.current.fen()}
        orientation={orientation}
        turnColor={toColor(chess.current.turn())}
        movableColor={status === 'playing' ? orientation : undefined}
        dests={status === 'playing' ? toDests(chess.current) : undefined}
        lastMove={lastMove}
        check={checkColor(chess.current)}
        coordinates={coords}
        onMove={onMove}
      />
      <div class="panel">
        {status === 'loading' && <p>Loading…</p>}
        {status === 'empty' && (
          <>
            <p>{def ? 'You have worked through every position with this habit. 🎉' : 'No mistakes due for review. 🎉'}</p>
            <p class="muted">Import and analyse more of your games to find new ones.</p>
            <button class="primary" onClick={() => go('games')}>Go to my games</button>
          </>
        )}
        {cur && status !== 'empty' && (
          <>
            <p class="prompt">
              {orientation === 'white' ? 'White' : 'Black'} to move. In your game you played{' '}
              <b>{done ? cur.playedSan : '…'}</b>
              {!done && ' and it cost you. Find something better.'}
            </p>
            <p class="muted small">
              {cur.judgement} · {cur.phase} · {cur.motifs.map((m) => MOTIF_NAMES[m] ?? m).join(', ')}
            </p>
          </>
        )}
        {status === 'checking' && <p>Checking your move with the engine…</p>}
        {msg && <p class={status === 'right' ? 'good' : 'bad'}>{msg}</p>}
        {done && cur?.explanation && <p class="why">{cur.explanation}</p>}
        <div class="row">
          {status === 'playing' && <button onClick={showBest}>Show best move</button>}
          {done && (
            <button class="primary" onClick={nextOne}>
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

