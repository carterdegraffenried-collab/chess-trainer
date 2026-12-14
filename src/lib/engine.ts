// Thin wrapper around the Stockfish WASM web worker (single-threaded lite build).
// Requests are queued so callers can simply `await engine.analyse(...)`.

export interface Score {
  /** Centipawns from White's point of view (undefined when a mate is found). */
  cp?: number;
  /** Moves to mate from White's point of view (+ = White mates). */
  mate?: number;
}

export interface Analysis extends Score {
  bestmove: string;
  pv: string[];
  depth: number;
}

export interface SearchOpts {
  depth?: number;
  movetime?: number;
  /** Stockfish "Skill Level" 0-20. Defaults to 20 (full strength). */
  skill?: number;
}

type Job = { fen: string; opts: SearchOpts; resolve: (a: Analysis) => void; reject: (e: unknown) => void };

/** Engine levels shown in the app. Elo values are rough guides only. */
export const LEVELS: { level: number; elo: string; skill: number; depth?: number; movetime?: number }[] = [
  { level: 1, elo: '~400', skill: 0, depth: 1 },
  { level: 2, elo: '~700', skill: 1, depth: 2 },
  { level: 3, elo: '~900', skill: 3, depth: 3 },
  { level: 4, elo: '~1100', skill: 5, depth: 5 },
  { level: 5, elo: '~1300', skill: 7, depth: 7 },
  { level: 6, elo: '~1500', skill: 10, depth: 9 },
  { level: 7, elo: '~1700', skill: 13, movetime: 400 },
  { level: 8, elo: '~1900', skill: 16, movetime: 700 },
  { level: 9, elo: '~2200', skill: 19, movetime: 1000 },
  { level: 10, elo: 'max', skill: 20, movetime: 1500 },
];

export function parseInfo(line: string, whiteToMove: boolean): Partial<Analysis> | null {
  if (!line.startsWith('info') || !line.includes(' pv ')) return null;
  const tok = line.split(' ');
  const out: Partial<Analysis> = {};
  for (let i = 0; i < tok.length; i++) {
    if (tok[i] === 'depth') out.depth = Number(tok[i + 1]);
    if (tok[i] === 'multipv' && tok[i + 1] !== '1') return null;
    if (tok[i] === 'score') {
      const v = Number(tok[i + 2]);
      const sign = whiteToMove ? 1 : -1;
      if (tok[i + 1] === 'cp') out.cp = v * sign;
      else if (tok[i + 1] === 'mate') out.mate = v * sign;
    }
    if (tok[i] === 'pv') {
      out.pv = tok.slice(i + 1);
      break;
    }
  }
  return out;
}

export class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private busy = false;
  private listener: ((line: string) => void) | null = null;

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`);
      } catch (e) {
        reject(e);
        return;
      }
      this.worker.onmessage = (ev) => {
        const line = String(ev.data);
        if (line === 'readyok') resolve();
        this.listener?.(line);
      };
      this.worker.onerror = (e) => reject(e);
      this.send('uci');
      this.send('setoption name Hash value 16');
      this.send('isready');
    });
    return this.ready;
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  analyse(fen: string, opts: SearchOpts = {}): Promise<Analysis> {
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, opts, resolve, reject });
      void this.pump();
    });
  }

  /** Drops queued (not yet started) jobs, e.g. when leaving a screen. */
  clearQueue() {
    for (const j of this.queue) j.reject(new Error('cancelled'));
    this.queue = [];
  }

  private async pump() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    try {
      await this.start();
      job.resolve(await this.run(job));
    } catch (e) {
      job.reject(e);
    } finally {
      this.busy = false;
      void this.pump();
    }
  }

  private run({ fen, opts }: Job): Promise<Analysis> {
    const whiteToMove = fen.split(' ')[1] !== 'b';
    return new Promise((resolve) => {
      let last: Partial<Analysis> = { depth: 0, pv: [] };
      this.listener = (line) => {
        const info = parseInfo(line, whiteToMove);
        if (info) last = { ...last, ...info, ...(info.mate !== undefined ? { cp: undefined } : { mate: undefined }) };
        if (line.startsWith('bestmove')) {
          this.listener = null;
          const best = line.split(' ')[1];
          resolve({
            bestmove: best,
            pv: last.pv?.length ? last.pv : [best],
            depth: last.depth ?? 0,
            cp: last.cp,
            mate: last.mate,
          });
        }
      };
      this.send(`setoption name Skill Level value ${opts.skill ?? 20}`);
      this.send(`position fen ${fen}`);
      if (opts.depth) this.send(`go depth ${opts.depth}`);
      else this.send(`go movetime ${opts.movetime ?? 1000}`);
    });
  }
}

/** One shared engine for the whole app. */
export const engine = new Engine();
