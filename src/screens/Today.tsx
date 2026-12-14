import { allMistakes, getSettings, kvGet, recentAttempts } from '../lib/db';
import { ENDGAMES } from '../data/endgames';
import { dueLines, getRepertoire } from './Openings';
import { go, loadProfile, streak, useAsync } from '../lib/store';
import { isDue } from '../lib/srs';
import { themeName } from '../lib/themes';

export const dayIndex = (ts: number) => Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / 86400000);

async function loadToday() {
  const [profile, attempts, settings, rep, due, mistakes, egDone] = await Promise.all([
    loadProfile(),
    recentAttempts(3000),
    getSettings(),
    getRepertoire(),
    dueLines(),
    allMistakes(),
    kvGet<string[]>('endgamesDone', []),
  ]);
  const today = dayIndex(Date.now());
  const todays = attempts.filter((a) => dayIndex(a.at) === today);
  return {
    profile,
    settings,
    rep,
    due,
    streak: streak(attempts.map((a) => dayIndex(a.at))),
    puzzlesToday: todays.filter((a) => a.kind === 'puzzle').length,
    openingsToday: todays.filter((a) => a.kind === 'opening').length,
    mistakesToday: todays.filter((a) => a.kind === 'mistake').length,
    endgameToday: todays.some((a) => a.kind === 'endgame' && a.success),
    mistakesDue: mistakes.filter((m) => isDue(m.card)).length,
    mistakesTotal: mistakes.length,
    nextEndgame: ENDGAMES.find((e) => !egDone.includes(e.id)) ?? ENDGAMES[Math.floor(Math.random() * ENDGAMES.length)],
  };
}

function PlanItem(p: { done: boolean; title: string; detail: string; onClick: () => void }) {
  return (
    <div class={`card plan ${p.done ? 'done' : ''}`} onClick={p.onClick}>
      <span class="check">{p.done ? '✓' : '○'}</span>
      <div>
        <b>{p.title}</b>
        <div class="muted small">{p.detail}</div>
      </div>
      <span>›</span>
    </div>
  );
}

export function Today() {
  const [d] = useAsync(loadToday);
  const standalone = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone);
  if (!d) return <div class="screen pad">Loading…</div>;
  const { profile: p } = d;
  const goal = d.settings.dailyPuzzles;
  return (
    <div class="screen">
      <header class="bar">
        <h1>Today</h1>
        <span class="pill">🔥 {d.streak} day{d.streak === 1 ? '' : 's'}</span>
        <button class="icon" onClick={() => go('settings')} aria-label="Settings">
          ⚙︎
        </button>
      </header>
      {!standalone && (
        <div class="panel tip">
          <b>Install on your iPhone:</b> in Safari tap <b>Share</b> → <b>Add to Home Screen</b>. It then opens full-screen and
          works offline.
        </div>
      )}
      <h2>Your training plan</h2>
      {d.rep.length === 0 ? (
        <PlanItem done={false} title="Pick your opening repertoire" detail="Choose what you play as White and as Black" onClick={() => go('openings')} />
      ) : (
        <PlanItem
          done={d.due.length === 0}
          title="Review your openings"
          detail={d.due.length ? `${d.due.length} line${d.due.length > 1 ? 's' : ''} due` : `All caught up (${d.openingsToday} reviewed today)`}
          onClick={() => go(d.due.length ? 'openings/drill' : 'openings')}
        />
      )}
      <PlanItem
        done={d.puzzlesToday >= goal}
        title="Tactics"
        detail={`${Math.min(d.puzzlesToday, goal)} / ${goal} puzzles${p.weakThemes.length ? ` · focus: ${p.weakThemes.slice(0, 2).map(themeName).join(', ')}` : ''}`}
        onClick={() => go('tactics')}
      />
      {d.mistakesTotal === 0 ? (
        <PlanItem done={false} title="Learn from your games" detail="Import and analyse your Chess.com / Lichess games" onClick={() => go('games')} />
      ) : (
        <PlanItem
          done={d.mistakesDue === 0}
          title="Fix your own mistakes"
          detail={d.mistakesDue ? `${d.mistakesDue} position${d.mistakesDue > 1 ? 's' : ''} from your games due` : `All caught up (${d.mistakesToday} today)`}
          onClick={() => go('mistakes')}
        />
      )}
      <PlanItem done={d.endgameToday} title={`Endgame: ${d.nextEndgame.name}`} detail={d.nextEndgame.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish'} onClick={() => go(`play/endgame/${d.nextEndgame.id}`)} />

      <h2>How you play</h2>
      <div class="stats">
        <div class="stat">
          <b>{p.puzzleRating}</b>
          <span>tactics rating</span>
        </div>
        <div class="stat">
          <b>{p.puzzleAttempts ? `${Math.round(p.puzzleSuccess * 100)}%` : '—'}</b>
          <span>puzzles solved</span>
        </div>
        <div class="stat">
          <b>{p.avgAccuracy !== null ? `${Math.round(p.avgAccuracy)}%` : '—'}</b>
          <span>game accuracy</span>
        </div>
      </div>
      {p.weakThemes.length > 0 && (
        <div class="panel">
          <h3>Weak spots</h3>
          <div class="chips">
            {p.weakThemes.map((t) => (
              <button class="chip" onClick={() => go(`tactics/theme/${t}`)}>
                {themeName(t)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div class="panel">
        <h3>Coach’s notes</h3>
        <ul>
          {p.insights.map((i) => (
            <li>{i}</li>
          ))}
        </ul>
      </div>
      {p.analysedGames > 0 && (
        <div class="panel">
          <h3>Mistakes per game by phase</h3>
          {(['opening', 'middlegame', 'endgame'] as const).map((ph) => (
            <div class="bar-row">
              <span>{ph}</span>
              <div class="meter">
                <div style={{ width: `${Math.min(100, p.phases[ph].perGame * 25)}%` }} />
              </div>
              <span class="small">{p.phases[ph].perGame.toFixed(1)}</span>
            </div>
          ))}
        </div>
      )}
      {p.openings.length > 0 && (
        <div class="panel">
          <h3>Your openings (imported games)</h3>
          {p.openings.slice(0, 6).map((o) => (
            <div class="row-between small">
              <span>{o.name}</span>
              <span class="muted">
                {o.games} games · {Math.round(o.score * 100)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
