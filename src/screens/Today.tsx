import { useEffect, useState } from 'preact/hooks';
import { getSettings, kvGet, recentAttempts, reviewGames, saveSettings } from '../lib/db';
import { recentTips } from '../lib/tips';
import { getRatings, headlineRating, importAllGames, syncRatings } from '../lib/sync';
import { ENDGAMES } from '../data/endgames';
import { dueLines, getRepertoire } from './Openings';
import { go, loadProfile, reviewMistakes, streak, useAsync } from '../lib/store';
import { isDue } from '../lib/srs';
import { themeName } from '../lib/themes';
import { headlinePatterns, loadMoments, loadPatterns } from '../lib/coach';

export const dayIndex = (ts: number) => Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / 86400000);

async function loadToday() {
  const [profile, attempts, settings, rep, due, mistakes, egDone, games, ratings, lastSync] = await Promise.all([
    loadProfile(),
    recentAttempts(3000),
    getSettings(),
    getRepertoire(),
    dueLines(),
    reviewMistakes(),
    kvGet<string[]>('endgamesDone', []),
    reviewGames(),
    getRatings(),
    kvGet<number>('lastSync', 0),
  ]);
  const [patterns, moments] = await Promise.all([loadPatterns(), loadMoments(10)]);
  const openMoments = moments.list.flatMap((g) => g.moments).filter((m) => !moments.done.includes(m.id));
  const today = dayIndex(Date.now());
  const todays = attempts.filter((a) => dayIndex(a.at) === today);
  return {
    profile,
    settings,
    tips: recentTips(games, mistakes),
    rating: headlineRating(ratings),
    lastSync,
    gameCount: games.length,
    rep,
    due,
    streak: streak(attempts.map((a) => dayIndex(a.at))),
    puzzlesToday: todays.filter((a) => a.kind === 'puzzle').length,
    openingsToday: todays.filter((a) => a.kind === 'opening').length,
    mistakesToday: todays.filter((a) => a.kind === 'mistake').length,
    endgameToday: todays.some((a) => a.kind === 'endgame' && a.success),
    mistakesDue: mistakes.filter((m) => isDue(m.card)).length,
    mistakesTotal: mistakes.length,
    patterns: headlinePatterns(patterns.stats),
    analysedGames: patterns.analysed,
    nextMoment: openMoments[openMoments.length - 1] ?? null,
    momentsLeft: openMoments.length,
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

function Onboarding({ onDone }: { onDone: () => void }) {
  const [user, setUser] = useState('');
  const [site, setSite] = useState<'chesscom' | 'lichess'>('chesscom');
  const [busy, setBusy] = useState('');
  async function save() {
    if (!user.trim()) return;
    const s = await getSettings();
    await saveSettings(site === 'chesscom' ? { ...s, chesscomUser: user.trim() } : { ...s, lichessUser: user.trim() });
    try {
      setBusy('Reading your rating…');
      await syncRatings();
      await importAllGames(setBusy);
    } catch (e) {
      setBusy(`${(e as Error).message}. You can sync later from Review.`);
    }
    onDone();
  }
  return (
    <div class="panel onboard">
      <h3>Let’s set you up</h3>
      <p class="small">Enter your username. The trainer reads your rating to set your level, and imports all your games to learn how you play.</p>
      <div class="seg">
        <button class={site === 'chesscom' ? 'on' : ''} onClick={() => setSite('chesscom')}>Chess.com</button>
        <button class={site === 'lichess' ? 'on' : ''} onClick={() => setSite('lichess')}>Lichess</button>
      </div>
      <input placeholder="Username" value={user} autocapitalize="off" autocorrect="off" onInput={(e) => setUser((e.target as HTMLInputElement).value)} />
      <button class="primary wide" disabled={!!busy} onClick={() => void save()}>
        {busy || 'Start'}
      </button>
    </div>
  );
}

export function Today() {
  const [d, reload] = useAsync(loadToday);
  const [syncMsg, setSyncMsg] = useState('');
  const standalone = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone);

  // Quietly refresh rating and new games a few times a day.
  useEffect(() => {
    if (!d || !navigator.onLine) return;
    if (!d.settings.chesscomUser && !d.settings.lichessUser) return;
    if (Date.now() - d.lastSync < 6 * 3600 * 1000) return;
    void (async () => {
      try {
        await syncRatings();
        const n = await importAllGames(() => setSyncMsg('Syncing your games…'));
        setSyncMsg(n ? `${n} new game${n > 1 ? 's' : ''} imported. Review them in the Review tab.` : '');
        reload();
      } catch {
        setSyncMsg('');
      }
    })();
  }, [!!d]);

  if (!d) return <div class="screen pad">Loading…</div>;
  const { profile: p } = d;
  const goal = d.settings.dailyPuzzles;
  const hasAccount = !!(d.settings.chesscomUser || d.settings.lichessUser);
  return (
    <div class="screen">
      <header class="bar">
        <h1>Home</h1>
        <span class="pill">🔥 {d.streak}</span>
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
      {!hasAccount && <Onboarding onDone={reload} />}
      {d.rating && (
        <div class="stats">
          <div class="stat">
            <b>{d.rating.value}</b>
            <span>
              {d.rating.site} {d.rating.kind}
            </span>
          </div>
          <div class="stat">
            <b>{p.puzzleRating}</b>
            <span>puzzle rating</span>
          </div>
          <div class="stat">
            <b>{p.avgAccuracy !== null ? `${Math.round(p.avgAccuracy)}%` : '—'}</b>
            <span>game accuracy</span>
          </div>
        </div>
      )}
      {syncMsg && <p class="pad small muted">{syncMsg}</p>}
      {hasAccount && (
        <>
          <h2>Coach tips from your recent games</h2>
          {d.tips.slice(0, 3).map((t) => (
            <div class="card tipcard">
              <b>{t.title}</b>
              <p class="small">{t.detail}</p>
              {t.action && (
                <button class="link" onClick={() => go(t.action!.route)}>
                  {t.action.label} →
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {d.patterns.length > 0 && (
        <>
          <h2>Your biggest habits</h2>
          <p class="pad small muted">From your last {d.analysedGames} reviewed games. Tap one to drill those positions.</p>
          {d.patterns.map((s, i) => (
            <div class="card habit" onClick={() => go(`mistakes/pattern/${s.def.id}`)}>
              <span class="rank">{i + 1}</span>
              <div>
                <b>{s.def.name}</b>
                <div class="small muted">
                  {s.count}× in {s.games} game{s.games > 1 ? 's' : ''}
                  {s.decisive > 0 && <span class="bad"> · cost you {s.decisive} game{s.decisive > 1 ? 's' : ''}</span>}
                </div>
                <div class="small">{s.def.advice}</div>
              </div>
              <span>›</span>
            </div>
          ))}
          <p class="pad">
            <button class="link" onClick={() => go('games/patterns')}>All patterns →</button>
          </p>
        </>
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
      {d.nextMoment && (
        <PlanItem
          done={false}
          title="Replay a turning point"
          detail={`Move ${d.nextMoment.moveNumber} vs ${d.nextMoment.opponent}: play it again against Stockfish · ${d.momentsLeft} left`}
          onClick={() => go(`play/moment/${encodeURIComponent(d.nextMoment!.gameId)}/${d.nextMoment!.index}`)}
        />
      )}
      <PlanItem done={d.endgameToday} title={`Endgame: ${d.nextEndgame.name}`} detail={d.nextEndgame.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish'} onClick={() => go(`play/endgame/${d.nextEndgame.id}`)} />

      <h2>How you play</h2>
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
