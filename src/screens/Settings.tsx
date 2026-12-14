import { useState } from 'preact/hooks';
import { getSettings, saveSettings, type Settings as S } from '../lib/db';
import { importBackup, shareBackup, wipeAll } from '../lib/backup';
import { go, useAsync } from '../lib/store';
import { getRatings, syncRatings } from '../lib/sync';

export function Settings() {
  const [s, refresh] = useAsync(getSettings);
  const [msg, setMsg] = useState('');
  const [ratings, refreshRatings] = useAsync(getRatings);
  if (!s) return null;
  const update = async (patch: Partial<S>) => {
    await saveSettings({ ...s, ...patch });
    refresh();
    if ('chesscomUser' in patch || 'lichessUser' in patch) {
      try {
        await syncRatings();
        refreshRatings();
      } catch (e) {
        setMsg(`Couldn’t read your rating: ${(e as Error).message}`);
      }
    }
  };
  const fmt = (r?: { rapid?: number; blitz?: number; bullet?: number }) =>
    r ? [r.rapid && `Rapid ${r.rapid}`, r.blitz && `Blitz ${r.blitz}`, r.bullet && `Bullet ${r.bullet}`].filter(Boolean).join(' · ') : '';
  async function onImport(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      await importBackup(JSON.parse(await f.text()));
      setMsg('Backup restored.');
      refresh();
    } catch (err) {
      setMsg(`Couldn’t restore: ${(err as Error).message}`);
    }
  }
  return (
    <div class="screen">
      <header class="bar">
        <button class="back" onClick={() => go('today')}>‹</button>
        <h1>Settings</h1>
      </header>
      <div class="panel form">
        <h3>Your accounts</h3>
        <p class="small muted">Used to read your rating and import your public games. Nothing is sent anywhere else.</p>
        <label>
          Chess.com username
          <input value={s.chesscomUser} autocapitalize="off" autocorrect="off" onChange={(e) => void update({ chesscomUser: (e.target as HTMLInputElement).value.trim() })} />
          {ratings?.chesscom && <span class="small muted">{fmt(ratings.chesscom)}</span>}
        </label>
        <label>
          Lichess username
          <input value={s.lichessUser} autocapitalize="off" autocorrect="off" onChange={(e) => void update({ lichessUser: (e.target as HTMLInputElement).value.trim() })} />
          {ratings?.lichess && <span class="small muted">{fmt(ratings.lichess)}</span>}
        </label>
      </div>
      <div class="panel form">
        <h3>Training</h3>
        <label>
          Daily puzzle goal
          <input type="number" min={1} max={100} value={s.dailyPuzzles} onChange={(e) => void update({ dailyPuzzles: Number((e.target as HTMLInputElement).value) || 10 })} />
        </label>
        <label class="check-label">
          <input type="checkbox" checked={s.coordinates} onChange={(e) => void update({ coordinates: (e.target as HTMLInputElement).checked })} />
          Show board coordinates
        </label>
      </div>
      <div class="panel">
        <h3>Backup</h3>
        <p class="small muted">
          Your progress lives only on this device. Export a backup now and then (save it to Files or iCloud Drive) so you never
          lose it, or to move to a new phone.
        </p>
        <div class="row">
          <button class="primary" onClick={() => void shareBackup()}>Export backup</button>
          <label class="button">
            Restore backup
            <input type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e)} />
          </label>
        </div>
        {msg && <p class="small">{msg}</p>}
      </div>
      <div class="panel">
        <h3>Danger zone</h3>
        <button
          class="danger"
          onClick={async () => {
            if (confirm('Erase all progress on this device? Export a backup first if you want to keep it.')) {
              await wipeAll();
              setMsg('All data erased.');
              refresh();
            }
          }}
        >
          Erase all data
        </button>
      </div>
      <div class="panel small muted">
        <p>
          Chess Trainer is free software (GPL-3.0). Engine: Stockfish 19 (GPL-3.0) via stockfish.js. Puzzles: Lichess puzzle
          database (CC0). Board: chessground (GPL-3.0).
        </p>
        <p>
          <a href="https://github.com/carterdegraffenried-collab/chess-trainer" target="_blank" rel="noreferrer">
            Source code
          </a>
        </p>
      </div>
    </div>
  );
}
