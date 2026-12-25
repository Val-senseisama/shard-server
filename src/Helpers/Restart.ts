/**
 * "Restart from today": lay late work back out over the days ahead.
 *
 * Pure, so the plan can be shown to the user before anything is written.
 *
 * It packs instead of shifting everything by the same number of days. A backlog
 * is often many tasks stuck on one date, and a uniform shift would put all of
 * them on today: the same wall, one day newer.
 *
 * Rules:
 *  - A quest's tasks never change order.
 *  - A task that isn't late keeps its day, unless late work ahead of it, or a
 *    full day, pushes it later. Nothing ever moves earlier.
 *  - Late work only lands on the user's working days, up to their daily limit
 *    counted across every quest.
 *
 * Days are counted from the user's local midnight, which the client sends,
 * because the server runs in UTC.
 */
const DAY = 86_400_000;
/** Enough for any real plan; stops a bad input from looping for ever. */
const MAX_DAYS = 3650;

export interface RestartTask {
  key: string;
  shardId: string;
  due: number;
}

export interface RestartInput {
  /** Open, dated tasks of every quest that has late work, in plan order. */
  tasks: RestartTask[];
  /** Due times of open tasks in quests that aren't being touched. */
  booked: number[];
  /** The user's local midnight, epoch ms. */
  todayStart: number;
  /** The user's local weekday today, 0 = Sunday. */
  weekday: number;
  workingDays: number[];
  maxPerDay: number;
}

export interface RestartMove {
  key: string;
  shardId: string;
  from: number;
  to: number;
  wasLate: boolean;
}

export function planRestart(input: RestartInput): RestartMove[] {
  const { todayStart, weekday } = input;
  const cap = Math.max(1, Math.floor(input.maxPerDay) || 1);
  // Old clients stored Sunday as 7.
  let days = new Set(input.workingDays.map((d) => (d === 7 ? 0 : d)).filter((d) => d >= 0 && d <= 6));
  if (days.size === 0) days = new Set([1, 2, 3, 4, 5]);

  const dayOf = (ms: number) => Math.floor((ms - todayStart) / DAY);
  const used = new Map<number, number>();
  const take = (d: number) => used.set(d, (used.get(d) ?? 0) + 1);
  const free = (d: number) => (used.get(d) ?? 0) < cap;
  for (const ms of input.booked) if (dayOf(ms) >= 0) take(dayOf(ms));

  // Oldest first across quests. The sort is stable, so equal dates keep plan order.
  const queue = [...input.tasks].sort((a, b) => a.due - b.due);
  const lastDay = new Map<string, number>();
  const moves: RestartMove[] = [];

  for (const task of queue) {
    const original = dayOf(task.due);
    const wasLate = original < 0;
    let day = Math.max(original, lastDay.get(task.shardId) ?? 0, 0);
    // A day the user already had is allowed even if it isn't a working day.
    while (!(free(day) && (day === original || days.has((weekday + day) % 7))) && day < MAX_DAYS) day++;

    take(day);
    lastDay.set(task.shardId, day);
    if (day !== original) {
      moves.push({
        key: task.key,
        shardId: task.shardId,
        from: task.due,
        to: task.due + (day - original) * DAY, // same time of day
        wasLate,
      });
    }
  }
  return moves;
}
