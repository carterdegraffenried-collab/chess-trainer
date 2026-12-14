// Learn → Your repertoire: openings you actually play in your 10-minute games.
import { addMyLine, getMyLines, loadRepertoire, removeMyLine } from '../lib/coach';
import { leakFixLine, type RepLine } from '../lib/repertoire';
import { go, useAsync } from '../lib/store';

/** "1. e4 e5 2. Nf3" from SAN moves starting at the initial position. */
export function fmtMoves(sans: string[], startPly = 0): string {
  return sans
    .map((m, i) => {
      const p = startPly + i;
      if (p % 2 === 0) return `${p / 2 + 1}. ${m}`;
      return i === 0 ? `${Math.ceil(p / 2)}… ${m}` : m;
    })
    .join(' ');
}

/** "move 7…Nf6" for a 1-based ply. */
export const moveLabel = (ply: number, san: string) => (ply % 2 === 1 ? `${(ply + 1) / 2}. ${san}` : `${ply / 2}… ${san}`);

const pct = (x: number) => `${Math.round(x * 100)}%`;

function edgeText(wc: number | null): string | null {
  if (wc === null) return null;
  const score = (wc + 1) / 2;
  const word = score >= 0.6 ? 'ahead' : score <= 0.4 ? 'behind' : 'about equal';
  return `After move 12 you are usually ${word} (engine expects ${pct(score)} for you).`;
}

function LineCard({ l, onSaved }: { l: RepLine; onSaved: () => void }) {
  async function practise(name: string, moves: string[], note: string) {
    const line = await addMyLine({ name, side: l.side, moves: moves.join(' '), note });
    onSaved();
    go(`openings/mine/drill/${line.id}`);
  }
  const scoreClass = l.score >= 0.55 ? 'good' : l.score <= 0.4 ? 'bad' : '';
  return (
    <div class="card rep-line">
      <div class="row-between">
        <b>{l.family}</b>
        <span class="small muted">{l.eco}</span>
      </div>
      <div class="small">
        {l.games} game{l.games > 1 ? 's' : ''} · you score <span class={scoreClass}>{pct(l.score)}</span>
      </div>
      {l.mainLine.length > 0 && <p class="mono small">{fmtMoves(l.mainLine)}</p>}
      {l.exit && (
        <p class="small">
          {l.exit.byUser ? (
            <>
              📖 You usually leave theory with <b>{moveLabel(l.exit.ply, l.exit.san)}</b> ({l.exit.count}×).
              {l.exit.bookMoves.length > 0 && <> Known moves there: {l.exit.bookMoves.slice(0, 4).join(', ')}.</>}
            </>
          ) : (
            <>
              📖 Your opponents usually leave theory with <b>{moveLabel(l.exit.ply, l.exit.san)}</b> ({l.exit.count}×). Look for a way to punish it.
            </>
          )}
        </p>
      )}
      {l.leak && (
        <p class="small leak">
          ⚠️ Where you lose the edge: <b>{moveLabel(l.leak.ply, l.leak.san)}</b> ({l.leak.count} game{l.leak.count > 1 ? 's' : ''}). Stronger was <b class="good">{l.leak.bestSan}</b>.
        </p>
      )}
      {edgeText(l.afterOpening) && <p class="small muted">{edgeText(l.afterOpening)}</p>}
      <div class="row">
        {l.mainLine.length > 0 && (
          <button onClick={() => void practise(`${l.family}: your main line`, l.mainLine, `This is the line you reach most often as ${l.side} in your games.`)}>
            Practice main line
          </button>
        )}
        {l.leak && (
          <button class="primary" onClick={() => void practise(`${l.family}: the fix`, leakFixLine(l.leak!), `Instead of ${l.leak!.san}, play ${l.leak!.bestSan}. Your usual move cost you the edge in ${l.leak!.count} game${l.leak!.count > 1 ? 's' : ''}.`)}>
            Drill the fix
          </button>
        )}
      </div>
    </div>
  );
}

export function MyRepertoire() {
  const [rep] = useAsync(loadRepertoire);
  const [mine, refreshMine] = useAsync(getMyLines);
  const header = (
    <header class="bar">
      <button class="back" onClick={() => go('learn')}>‹</button>
      <h1>Your repertoire</h1>
    </header>
  );
  if (!rep) return <div class="screen">{header}<p class="pad">Reading your games…</p></div>;
  if (!rep.games) {
    return (
      <div class="screen">
        {header}
        <div class="panel">
          <p>Import your games first. The trainer will then show which openings you play, where you leave theory, and where you tend to go wrong.</p>
          <button class="primary" onClick={() => go('games')}>Import my games</button>
        </div>
      </div>
    );
  }
  const { first } = rep;
  const firstText = (list: { move: string; n: number; share: number }[], prefix: string) =>
    list.slice(0, 3).map((m) => `${prefix}${m.move} ${pct(m.share)}`).join(' · ');
  const side = (s: 'white' | 'black') => rep.lines.filter((l) => l.side === s && l.games >= 2).slice(0, 8);
  const anyLeak = rep.lines.some((l) => l.leak);
  return (
    <div class="screen">
      {header}
      <div class="panel">
        <h3>What you play</h3>
        <p class="small">From {rep.games} games in your review set.</p>
        {first.white.length > 0 && <p class="small"><b>As White:</b> {firstText(first.white, '1.')}</p>}
        {first.blackVsE4.length > 0 && <p class="small"><b>vs 1.e4:</b> {firstText(first.blackVsE4, '1…')}</p>}
        {first.blackVsD4.length > 0 && <p class="small"><b>vs 1.d4:</b> {firstText(first.blackVsD4, '1…')}</p>}
        {!anyLeak && <p class="small muted">Review your games (Review tab) so the engine can find where you lose the edge in the opening.</p>}
      </div>
      {mine && mine.length > 0 && (
        <>
          <h2>Your saved lines</h2>
          {mine.map((l) => (
            <div class="card">
              <div class="row-between">
                <b>{l.name}</b>
                <span class="small muted">as {l.side}</span>
              </div>
              <p class="mono small">{fmtMoves(l.moves.split(' '))}</p>
              <div class="row">
                <button class="primary" onClick={() => go(`openings/mine/drill/${l.id}`)}>Drill</button>
                <button onClick={() => void removeMyLine(l.id).then(refreshMine)}>Remove</button>
              </div>
            </div>
          ))}
        </>
      )}
      {(['white', 'black'] as const).map((s) =>
        side(s).length ? (
          <>
            <h2>As {s === 'white' ? 'White' : 'Black'}</h2>
            {side(s).map((l) => (
              <LineCard l={l} onSaved={refreshMine} />
            ))}
          </>
        ) : null,
      )}
    </div>
  );
}
