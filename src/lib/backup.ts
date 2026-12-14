// One-tap backup: everything is stored only on this device, so export often.
import { db, STORES } from './db';

export interface BackupFile {
  app: 'chess-trainer';
  version: 1;
  exportedAt: string;
  stores: Record<string, unknown[]>;
  kv: Record<string, unknown>;
}

export async function exportBackup(): Promise<BackupFile> {
  const d = await db();
  const stores: Record<string, unknown[]> = {};
  for (const s of STORES) if (s !== 'kv') stores[s] = await d.getAll(s);
  const kv: Record<string, unknown> = {};
  for (const k of await d.getAllKeys('kv')) kv[String(k)] = await d.get('kv', k);
  return { app: 'chess-trainer', version: 1, exportedAt: new Date().toISOString(), stores, kv };
}

export async function importBackup(file: BackupFile) {
  if (file?.app !== 'chess-trainer' || file.version !== 1) throw new Error('This is not a Chess Trainer backup file.');
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  for (const [k, v] of Object.entries(file.kv ?? {})) await tx.objectStore('kv').put(v, k);
  for (const s of STORES) {
    if (s === 'kv') continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const row of file.stores[s] ?? []) await tx.objectStore(s).put(row as any);
  }
  await tx.done;
}

/** Saves the backup. Uses the iOS share sheet when possible (works in home-screen apps). */
export async function shareBackup() {
  const data = await exportBackup();
  const name = `chess-trainer-backup-${data.exportedAt.slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Chess Trainer backup' });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function wipeAll() {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  await tx.done;
}
