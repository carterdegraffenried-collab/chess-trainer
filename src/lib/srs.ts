// Small SM-2 style spaced-repetition scheduler.
export interface Card {
  id: string;
  ease: number;
  /** Interval in days. */
  interval: number;
  reps: number;
  lapses: number;
  /** Due timestamp (ms). */
  due: number;
  last?: number;
}

const DAY = 24 * 60 * 60 * 1000;

export function newCard(id: string, now = Date.now()): Card {
  return { id, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now };
}

/** quality: 5 = perfect, 4 = correct after hesitation, 3 = one slip, <3 = failed. */
export function review(card: Card, quality: number, now = Date.now()): Card {
  const c = { ...card, last: now };
  if (quality < 3) {
    c.reps = 0;
    c.lapses += 1;
    c.interval = 0;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.due = now + 10 * 60 * 1000; // see it again in 10 minutes
    return c;
  }
  c.reps += 1;
  c.interval = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round(Math.max(1, c.interval) * c.ease);
  c.ease = Math.max(1.3, c.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  c.due = now + c.interval * DAY;
  return c;
}

export const isDue = (c: Card, now = Date.now()) => c.due <= now;

/** Quality from the number of errors made while reviewing. */
export const qualityFromErrors = (errors: number) => (errors === 0 ? 5 : errors === 1 ? 3 : 1);
