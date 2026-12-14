// Review → pattern breakdown and time-use pages.
import { loadPatterns, loadTimeUse } from '../lib/coach';
import { CONTEXT_PATTERNS, type PatternStat } from '../lib/patterns';
import { reviewGames } from '../lib/db';
import { moveTimes } from '../lib/clocks';
import { positionsFromPgn } from '../lib/gameAnalysis';
import { go, useAsync } from '../lib/store';
import { LineChart, SERIES_YOU, SERIES_OPP } from '../components/LineChart';
import { themeName } from '../lib/themes';

function Header({ title }: { title: string }) {
  return (
    <header class="bar">
      <button class="back" onClick={() => go('games')}>‹</button>
      <h1>{title}</h1>
    </header>
  );
}

function PatternCard({ s, max }: { s: PatternStat; max: number }) {
  return (
    <div class="card">
      <div class="row-between">
        <b>{s.def.name}</b>
        <span class="small muted">{s.count}×</span>
      </div>
      <div class="meter blue">
        <div style={{ width: `${(100 * s.count) / max}%` }} />
      </div>
      <p class="small">
        In {s.games} game{s.games > 1 ? 's' : ''}
        {s.decisive > 0 ? <span class="bad"> · decided {s.decisive} loss{s.decisive > 1 ? 'es' : ''}</span> : null}
      </p>
      <p class="small">{s.def.advice}</p>
      <div class="row">
        <button class="primary" onClick={() => go(`mistakes/pattern/${s.def.id}`)}>Drill these positions</button>
        {s.def.theme && <button onClick={() => go(`tactics/theme/${s.def.theme}`)}>{themeName(s.def.theme)} puzzles</button>}
      </div>
    </div>
  );
}

export function PatternsPage() {
  const [d] = useAsync(loadPatterns);
  if (!d) return <div class="screen"><Header title="Your mistake patterns" /><p class="pad">Reading your games…</p></div>;
  const habits = d.stats.filter((s) => !CONTEXT_PATTERNS.has(s.def.id));
  const context = d.stats.filter((s) => CONTEXT_PATTERNS.has(s.def.id));
  const max = Math.max(1, ...d.stats.map((s) => s.count));
  return (
    <div class="screen">
      <Header title="Your mistake patterns" />
      {!d.stats.length ? (
        <div class="panel">
          <p>No patterns yet. Review some games first and the trainer will group your mistakes by type.</p>
          <button class="primary" onClick={() => go('games')}>Review games</button>
        </div>
      ) : (
        <>
          <p class="pad small muted">
            From {d.analysed} reviewed games. Ordered by how much they cost you: a mistake that turned a playable game into a loss counts extra.
          </p>
          <h2>What goes wrong</h2>
          {habits.map((s) => (
            <PatternCard s={s} max={max} />
          ))}
          {context.length > 0 && (
            <>
              <h2>When it goes wrong</h2>
              {context.map((s) => (
                <PatternCard s={s} max={max} />
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Average share of your clock left after each of your first 40 moves. */
async function clockCurve() {
  const sums: number[] = [];
  const ns: number[] = [];
  const oppSums: number[] = [];
  const oppNs: number[] = [];
  for (const g of await reviewGames()) {
    let plies: number;
    try {
      plies = positionsFromPgn(g.pgn).length - 1;
    } catch {
      continue;
    }
    const t = moveTimes(g.pgn, g.timeControl, plies);
    if (!t?.length) continue;
    const userWhite = g.userColor === 'white';
    for (const [list, s, n] of [
      [t.filter((x) => x.white === userWhite), sums, ns],
      [t.filter((x) => x.white !== userWhite), oppSums, oppNs],
    ] as const) {
      if (!list.length) continue;
      const start = list[0].left + list[0].spent;
      if (start <= 0) continue;
      list.slice(0, 40).forEach((x, i) => {
        s[i] = (s[i] ?? 0) + x.left / start;
        n[i] = (n[i] ?? 0) + 1;
      });
    }
  }
  const pts = (s: number[], n: number[]) => s.map((v, i) => ({ x: i + 1, y: (100 * v) / n[i] })).filter((p, i) => n[i] >= 3);
  return { you: pts(sums, ns), opp: pts(oppSums, oppNs) };
}

const secs = (s: number) => `${s.toFixed(s < 10 ? 1 : 0)}s`;

export function TimePage() {
  const [t] = useAsync(loadTimeUse);
  const [curve] = useAsync(clockCurve);
  if (t === undefined) return <div class="screen"><Header title="Your time use" /><p class="pad">Reading your clocks…</p></div>;
  if (t === null) {
    return (
      <div class="screen">
        <Header title="Your time use" />
        <div class="panel">
          <p>No clock data yet. Sync your games: Chess.com and Lichess both record how long each move took.</p>
        </div>
      </div>
    );
  }
  const maxPhase = Math.max(1, t.avgByPhase.opening, t.avgByPhase.middlegame, t.avgByPhase.endgame);
  const maxErr = Math.max(1, t.errorRateFast, t.errorRateNormal, t.errorRateLowClock);
  return (
    <div class="screen">
      <Header title="Your time use" />
      <div class="panel">
        <h3>Coach’s read</h3>
        <ul>
          {t.insights.map((i) => (
            <li>{i}</li>
          ))}
        </ul>
        <p class="small muted">From {t.games} games and {t.moves} of your moves.</p>
      </div>
      <div class="stats">
        <div class="stat">
          <b>{Math.round(t.openingShare * 100)}%</b>
          <span>clock used by move 10</span>
        </div>
        <div class="stat">
          <b>{Math.round(t.timeTroubleShare * 100)}%</b>
          <span>games under 1 min</span>
        </div>
        <div class="stat">
          <b>
            {t.lossesOnTime}/{t.losses}
          </b>
          <span>losses on time</span>
        </div>
      </div>
      {curve && curve.you.length > 3 && (
        <div class="panel">
          <h3>How your clock runs down</h3>
          <LineChart
            label="Average share of the clock left after each move, you versus your opponents"
            series={[
              { name: 'You', color: SERIES_YOU, points: curve.you },
              { name: 'Opponents', color: SERIES_OPP, points: curve.opp },
            ]}
            yMax={100}
            yFormat={(y) => `${Math.round(y)}%`}
            xLabel={(x) => `Move ${x}`}
          />
        </div>
      )}
      <div class="panel">
        <h3>Average time per move</h3>
        {(['opening', 'middlegame', 'endgame'] as const).map((ph) => (
          <div class="bar-row">
            <span>{ph}</span>
            <div class="meter blue">
              <div style={{ width: `${(100 * t.avgByPhase[ph]) / maxPhase}%` }} />
            </div>
            <span class="small">{secs(t.avgByPhase[ph])}</span>
          </div>
        ))}
      </div>
      <div class="panel">
        <h3>Mistakes per 100 moves</h3>
        {(
          [
            ['Fast (<5s)', t.errorRateFast, t.samples.fast],
            ['Normal', t.errorRateNormal, t.samples.normal],
            ['Under 1 min', t.errorRateLowClock, t.samples.low],
          ] as const
        ).map(([k, v, n]) => (
          <div class="bar-row">
            <span class="nocap">{k}</span>
            <div class="meter blue">
              <div style={{ width: n ? `${(100 * v) / maxErr}%` : '0' }} />
            </div>
            <span class="small">{n ? v.toFixed(1) : '—'}</span>
          </div>
        ))}
        {t.samples.fast + t.samples.normal + t.samples.low === 0 && <p class="small muted">Review some games to see your error rates.</p>}
        <p class="small muted">
          {Math.round(t.fastShare * 100)}% of your moves take under 5 seconds; {t.longThinks ? ` you had ${t.longThinks} think${t.longThinks > 1 ? 's' : ''} of a minute or more.` : ' you never spent a minute or more on one move.'}
        </p>
      </div>
    </div>
  );
}
