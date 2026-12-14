import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { OPENINGS, findLine, type Opening, type OpeningLine } from '../data/openings';
import { addAttempt, allCards, getCard, getSettings, kvGet, kvSet, putCard } from '../lib/db';
import { checkColor, playSan, toColor, toDests } from '../lib/chessutil';
import { isDue, newCard, qualityFromErrors, review, type Card } from '../lib/srs';
import { go, useAsync } from '../lib/store';
import { ENDGAMES } from '../data/endgames';
import { getMyLines, type MyLine } from '../lib/coach';
import { MyRepertoire } from './MyRepertoire';

const MINE: Opening = { id: 'mine', name: 'Your repertoire', side: 'white', level: 'intermediate', summary: '', ideas: [], lines: [] };

/** Find a built-in line or one of your own (from your games). */
function findAnyLine(id: string, mine: MyLine[]): { opening: Opening; line: OpeningLine } | null {
  const m = mine.find((l) => l.id === id);
  if (m) return { opening: { ...MINE, side: m.side, name: 'Your line' }, line: m };
  return findLine(id);
}

export const getRepertoire = () => kvGet<string[]>('repertoire', []);

/** Lines due for review across the user's repertoire. */
export async function dueLines(): Promise<string[]> {
  const rep = await getRepertoire();
  const cards = new Map((await allCards()).map((c) => [c.id, c]));
  const out: string[] = [];
  for (const l of await getMyLines()) {
    const c = cards.get(l.id);
    if (!c || isDue(c)) out.push(l.id);
  }
  for (const o of OPENINGS) {
    if (!rep.includes(o.id)) continue;
    for (const l of o.lines) {
      const c = cards.get(l.id);
      if (!c || isDue(c)) out.push(l.id);
    }
  }
  return out;
}

export function Openings({ route }: { route: string[] }) {
  const [, id, mode, lineId] = route;
  if (id === 'drill') return <Drill lineIds={null} />;
  if (id === 'mine') return mode === 'drill' && lineId ? <Drill lineIds={[lineId]} /> : <MyRepertoire />;
  const opening = OPENINGS.find((o) => o.id === id);
  if (opening && mode === 'learn' && lineId) return <Learn opening={opening} line={opening.lines.find((l) => l.id === lineId)!} />;
  if (opening && mode === 'drill') return <Drill lineIds={lineId ? [lineId] : opening.lines.map((l) => l.id)} />;
  if (opening) return <OpeningDetail opening={opening} />;
  return <OpeningList />;
}

function OpeningList() {
  const [rep, refresh] = useAsync(getRepertoire);
  const [due] = useAsync(dueLines, [rep]);
  const [egDone] = useAsync(() => kvGet<string[]>('endgamesDone', []));
  const toggle = async (id: string) => {
    const r = await getRepertoire();
    await kvSet('repertoire', r.includes(id) ? r.filter((x) => x !== id) : [...r, id]);
    refresh();
  };
  const section = (side: 'white' | 'black') => (
    <>
      <h2>As {side === 'white' ? 'White' : 'Black'}</h2>
      {OPENINGS.filter((o) => o.side === side).map((o) => (
        <div class="card row-between" onClick={() => go(`openings/${o.id}`)}>
          <div>
            <b>{o.name}</b>
            <div class="muted small">
              {o.against ? `vs ${o.against} · ` : ''}
              {o.level} · {o.lines.length} lines
            </div>
          </div>
          <button
            class={rep?.includes(o.id) ? 'chip on' : 'chip'}
            onClick={(e) => {
              e.stopPropagation();
              void toggle(o.id);
            }}
          >
            {rep?.includes(o.id) ? '✓ Mine' : '+ Add'}
          </button>
        </div>
      ))}
    </>
  );
  return (
    <div class="screen">
      <header class="bar">
        <h1>Learn</h1>
      </header>
      <div class="card row-between hero" onClick={() => go('learn/mine')}>
        <div>
          <b>♞ Your repertoire</b>
          <div class="muted small">Built from your 10-minute games: what you play, where you leave theory, and where you lose the edge.</div>
        </div>
        <span>›</span>
      </div>
      <div class="panel">
        <p>
          Add openings to <b>your repertoire</b>. Lines you add come back for review on a spaced-repetition schedule
          so they stick.
        </p>
        <button class="primary" disabled={!due?.length} onClick={() => go('openings/drill')}>
          {due?.length ? `Review ${due.length} due line${due.length > 1 ? 's' : ''}` : 'Nothing due right now'}
        </button>
      </div>
      {section('white')}
      {section('black')}
      <h2>Endgames</h2>
      {ENDGAMES.map((e) => (
        <div class="card row-between" onClick={() => go(`play/endgame/${e.id}`)}>
          <div>
            <b>{e.name}</b>
            <div class="muted small">
              {e.goal === 'win' ? 'Win it' : 'Hold the draw'} vs Stockfish · {e.level}
            </div>
          </div>
          <span>{egDone?.includes(e.id) ? '✅' : '›'}</span>
        </div>
      ))}
    </div>
  );
}

function OpeningDetail({ opening }: { opening: Opening }) {
  const [cards] = useAsync(async () => new Map((await allCards()).map((c) => [c.id, c])));
  const status = (l: OpeningLine) => {
    const c = cards?.get(l.id);
    if (!c) return 'new';
    if (isDue(c)) return 'due';
    const days = Math.max(1, Math.round((c.due - Date.now()) / 86400000));
    return `next in ${days}d`;
  };
  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go('learn')}>‹</button>
        <h1>{opening.name}</h1>
      </header>
      <div class="panel">
        <p>{opening.summary}</p>
        <h3>Key ideas</h3>
        <ul>
          {opening.ideas.map((i) => (
            <li>{i}</li>
          ))}
        </ul>
      </div>
      {opening.lines.map((l) => (
        <div class="card">
          <div class="row-between">
            <b>{l.name}</b>
            <span class="muted small">{status(l)}</span>
          </div>
          <p class="mono small">{l.moves}</p>
          <div class="row">
            <button onClick={() => go(`openings/${opening.id}/learn/${l.id}`)}>Learn</button>
            <button class="primary" onClick={() => go(`openings/${opening.id}/drill/${l.id}`)}>Drill</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Learn({ opening, line }: { opening: Opening; line: OpeningLine }) {
  const moves = line.moves.split(' ');
  const [ply, setPly] = useState(0);
  const [coords] = useAsync(async () => (await getSettings()).coordinates);
  const c = new Chess();
  let last: [string, string] | null = null;
  for (const san of moves.slice(0, ply)) {
    const m = playSan(c, san);
    if (m) last = [m.from, m.to];
  }
  const moveNo = (i: number) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '');
  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go(`openings/${opening.id}`)}>‹</button>
        <h1>{line.name}</h1>
      </header>
      <Board fen={c.fen()} orientation={opening.side} lastMove={last} check={checkColor(c)} coordinates={coords ?? true} />
      <div class="panel">
        <p class="mono small moves">
          {moves.map((m, i) => (
            <span class={i === ply - 1 ? 'cur' : ''} onClick={() => setPly(i + 1)}>
              {moveNo(i)}
              {m}{' '}
            </span>
          ))}
        </p>
        {ply === moves.length && <p>{line.note}</p>}
        <div class="row">
          <button onClick={() => setPly(0)}>⏮</button>
          <button onClick={() => setPly(Math.max(0, ply - 1))}>◀</button>
          <button class="primary" onClick={() => setPly(Math.min(moves.length, ply + 1))}>▶</button>
          <button onClick={() => go(`openings/${opening.id}/drill/${line.id}`)}>Drill it</button>
        </div>
      </div>
    </div>
  );
}

function Drill({ lineIds }: { lineIds: string[] | null }) {
  const [queue, setQueue] = useState<string[] | null>(lineIds);
  const [idx, setIdx] = useState(0);
  const [, setTick] = useState(0);
  const [msg, setMsg] = useState('');
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [done, setDone] = useState(false);
  const [coords] = useAsync(async () => (await getSettings()).coordinates);
  const chess = useRef(new Chess());
  const ply = useRef(0);
  const errors = useRef(0);
  const [mine] = useAsync(getMyLines);

  useEffect(() => {
    if (!lineIds) void dueLines().then(setQueue);
  }, []);

  const current = queue?.[idx] && mine ? findAnyLine(queue[idx], mine) : null;
  const moves = current?.line.moves.split(' ') ?? [];
  const side = current?.opening.side ?? 'white';

  useEffect(() => {
    if (!current) return;
    chess.current = new Chess();
    ply.current = 0;
    errors.current = 0;
    setMsg('');
    setShapes([]);
    setLastMove(null);
    setDone(false);
    setTick((t) => t + 1);
    autoplay();
  }, [current?.line.id]);

  function userToMove() {
    return toColor(chess.current.turn()) === side;
  }

  function autoplay() {
    if (ply.current >= moves.length) return void finish();
    if (userToMove()) return;
    setTimeout(() => {
      const m = playSan(chess.current, moves[ply.current]);
      if (m) setLastMove([m.from, m.to]);
      ply.current++;
      setTick((t) => t + 1);
      if (ply.current >= moves.length) finish();
    }, 350);
  }

  async function finish() {
    if (!current) return;
    setDone(true);
    const q = qualityFromErrors(errors.current);
    const card: Card = (await getCard(current.line.id)) ?? newCard(current.line.id);
    await putCard(review(card, q));
    await addAttempt({ kind: 'opening', ref: current.line.id, themes: ['opening'], success: errors.current === 0, at: Date.now() });
    setMsg(errors.current === 0 ? `Perfect! ${current.line.note}` : `Done with ${errors.current} slip${errors.current > 1 ? 's' : ''}. This line will come back sooner.`);
  }

  function onMove(orig: string, dest: string) {
    if (done) return;
    const expected = moves[ply.current];
    const probe = new Chess(chess.current.fen());
    let m;
    try {
      m = probe.move({ from: orig, to: dest, promotion: 'q' });
    } catch {
      return;
    }
    if (m.san !== expected) {
      errors.current++;
      const right = new Chess(chess.current.fen()).move(expected);
      setShapes([{ orig: right.from as DrawShape['orig'], dest: right.to as DrawShape['orig'], brush: 'green' }]);
      setMsg(`In this line we play ${expected}. Play it to continue.`);
      setTick((t) => t + 1);
      return;
    }
    playSan(chess.current, expected);
    setLastMove([m.from, m.to]);
    setShapes([]);
    setMsg('');
    ply.current++;
    setTick((t) => t + 1);
    autoplay();
  }

  if (queue && !queue.length) {
    return (
      <div class="screen">
        <header class="bar">
          <button class="back" onClick={() => go('openings')}>‹</button>
          <h1>Opening review</h1>
        </header>
        <div class="panel">
          <p>Nothing to review. Add openings to your repertoire first, or come back later.</p>
        </div>
      </div>
    );
  }

  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go(current ? (current.opening.id === 'mine' ? 'learn/mine' : `openings/${current.opening.id}`) : 'openings')}>‹</button>
        <h1>{current ? `${current.opening.name}: ${current.line.name}` : 'Loading…'}</h1>
      </header>
      <Board
        fen={chess.current.fen()}
        orientation={side}
        turnColor={toColor(chess.current.turn())}
        movableColor={!done && userToMove() ? side : undefined}
        dests={!done && userToMove() ? toDests(chess.current) : undefined}
        lastMove={lastMove}
        check={checkColor(chess.current)}
        shapes={shapes}
        coordinates={coords ?? true}
        onMove={onMove}
      />
      <div class="panel">
        {!done && !msg && <p class="prompt">Play the repertoire move for {side}.</p>}
        {msg && <p class={done && errors.current === 0 ? 'good' : ''}>{msg}</p>}
        {queue && (
          <p class="muted small">
            Line {idx + 1} of {queue.length}
          </p>
        )}
        {done && (
          <div class="row">
            {queue && idx + 1 < queue.length ? (
              <button class="primary" onClick={() => setIdx(idx + 1)}>
                Next line →
              </button>
            ) : (
              <button class="primary" onClick={() => go(current?.opening.id === 'mine' ? 'learn/mine' : 'openings')}>
                Finish
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
