/**
 * Partner alerts — telling an accountability partner that a goal has gone quiet.
 *
 * This is the promise the product is sold on ("someone gets told if you stop"),
 * and until now `partner_progress` existed as a kind that nothing ever sent.
 *
 * The rules are deliberately conservative, because a false alarm here is worse
 * than a missed one: it tells your friend you failed when you didn't.
 *
 *  - Quiet alone isn't enough. A plan that only runs on Saturdays is quiet every
 *    Wednesday, so there must also be a missed task (or a missed daily habit).
 *  - Two alerts per quiet spell, then silence. After that the partner knows.
 *  - Each stage is a WINDOW, not a minimum, so goals abandoned long ago don't
 *    all fire at once, and a missed cron run is still picked up the next day.
 *  - Only a current, unblocked friend is told. Unfriending does not remove
 *    someone from `participants`, so that has to be checked here.
 *  - An anonymous goal never names its owner.
 */

import Friendship from "../models/Friendship.js";
import MiniGoal from "../models/MiniGoal.js";
import Shard from "../models/Shard.js";
import { User } from "../models/User.js";
import { mapWithConcurrency } from "./Helpers.js";
import { notify } from "./Notify.js";
import { OPEN_STATUSES } from "./ShardLifecycle.js";

const DAY = 86_400_000;

/** Quiet days before the first alert, before the second, and when we stop. */
const DEFAULT_STAGES = [3, 7, 14] as const;
/** A weekly check-in can legitimately be 13 days apart (Monday, then Sunday). */
const SLOW_HABIT_STAGES = [14, 21, 28] as const;

interface AlertableShard {
  status: string;
  questType?: string;
  cadence?: string;
  lastActivityAt?: Date | null;
  createdAt?: Date;
  timeline?: { startDate?: Date | null };
}

interface TaskLike {
  completed?: boolean;
  deleted?: boolean;
  dueDate?: Date | null;
}

const lastTouched = (shard: AlertableShard): number | null => {
  const at = shard.lastActivityAt ?? shard.createdAt;
  return at ? new Date(at).getTime() : null;
};

/** Which alert this goal is due, if any. Pure. */
export function quietStage(
  shard: AlertableShard,
  now: Date = new Date()
): { stage: 1 | 2; quietDays: number } | null {
  // Pausing is how someone says "not now"; it must never trigger an alert.
  if (!(OPEN_STATUSES as readonly string[]).includes(shard.status)) return null;

  const start = shard.timeline?.startDate;
  if (start && new Date(start).getTime() > now.getTime()) return null;

  const last = lastTouched(shard);
  if (last === null) return null;

  const slow = shard.questType === "habit" && shard.cadence !== "daily";
  const [first, second, stop] = slow ? SLOW_HABIT_STAGES : DEFAULT_STAGES;
  const quietDays = Math.floor((now.getTime() - last) / DAY);

  if (quietDays < first || quietDays >= stop) return null;
  return { stage: quietDays >= second ? 2 : 1, quietDays };
}

/**
 * Whether anything was actually missed. Pure.
 *
 * A full day of grace past the due date, so a task due today is never counted
 * as missed because of a timezone difference.
 */
export function hasMissedWork(
  shard: AlertableShard,
  tasks: TaskLike[],
  now: Date = new Date()
): boolean {
  // Habits are missed by not checking in; `quietStage` already measured that.
  if (shard.questType === "habit") return true;
  return tasks.some(
    (t) =>
      !t.completed &&
      !t.deleted &&
      !!t.dueDate &&
      new Date(t.dueDate).getTime() < now.getTime() - DAY
  );
}

/** `ownerName` is null for an anonymous goal. */
export function partnerAlertCopy(
  ownerName: string | null,
  goal: string,
  quietDays: number,
  stage: 1 | 2
): { title: string; body: string } {
  const who = ownerName ?? "Your partner";
  return stage === 1
    ? {
        title: `${who} has gone quiet`,
        body: `Nothing done on "${goal}" in ${quietDays} days. A quick message from you could restart it.`,
      }
    : {
        title: `${who} still hasn't restarted`,
        body: `"${goal}" has been untouched for ${quietDays} days. Ask what's in the way.`,
      };
}

/** True only for a mutual, accepted friendship with no block in either direction. */
async function stillFriends(a: string, b: string): Promise<boolean> {
  const rows = await Friendship.find({
    $or: [
      { user: a, friend: b },
      { user: b, friend: a },
    ],
  })
    .select("status")
    .lean();
  return (
    rows.some((r) => r.status === "accepted") && !rows.some((r) => r.status === "blocked")
  );
}

/**
 * Alert the given partners about goals that have gone quiet.
 *
 * At most one alert per partner per run, worst first. Anything skipped is still
 * inside its window tomorrow, so it is delayed rather than lost.
 *
 * Returns the number of partners alerted.
 */
export async function sendPartnerAlerts(
  partnerIds: string[],
  now: Date = new Date()
): Promise<number> {
  if (partnerIds.length === 0) return 0;

  const shards = (await Shard.find({
    status: { $in: OPEN_STATUSES },
    participants: {
      $elemMatch: { user: { $in: partnerIds }, role: "accountability_partner" },
    },
  })
    .select(
      "title owner participants status questType cadence isAnonymous lastActivityAt createdAt timeline"
    )
    .lean()) as any[];

  const quiet = shards
    .map((shard) => ({ shard, due: quietStage(shard, now) }))
    .filter((x): x is { shard: any; due: { stage: 1 | 2; quietDays: number } } => !!x.due)
    .sort((a, b) => b.due.quietDays - a.due.quietDays);
  if (quiet.length === 0) return 0;

  const [miniGoals, owners] = await Promise.all([
    MiniGoal.find({ shardId: { $in: quiet.map((q) => q.shard._id) }, completed: false })
      .select("shardId tasks")
      .lean(),
    User.find({ _id: { $in: quiet.map((q) => q.shard.owner) }, isActive: true })
      .select("username")
      .lean(),
  ]);

  const tasksByShard = new Map<string, TaskLike[]>();
  for (const mg of miniGoals as any[]) {
    const key = mg.shardId.toString();
    tasksByShard.set(key, [...(tasksByShard.get(key) ?? []), ...(mg.tasks ?? [])]);
  }
  const ownerName = new Map((owners as any[]).map((o) => [o._id.toString(), o.username]));

  const alertable = quiet.filter(
    ({ shard }) =>
      ownerName.has(shard.owner.toString()) &&
      hasMissedWork(shard, tasksByShard.get(shard._id.toString()) ?? [], now)
  );

  const results = await mapWithConcurrency(partnerIds, 10, async (partnerId) => {
    for (const { shard, due } of alertable) {
      const ownerId = shard.owner.toString();
      const isPartner = shard.participants.some(
        (p: any) => p.user.toString() === partnerId && p.role === "accountability_partner"
      );
      if (!isPartner || ownerId === partnerId) continue;
      if (!(await stillFriends(ownerId, partnerId))) continue;

      const shardId = shard._id.toString();
      const result = await notify({
        userId: partnerId,
        kind: "partner_progress",
        ...partnerAlertCopy(
          shard.isAnonymous ? null : ownerName.get(ownerId)!,
          shard.title,
          due.quietDays,
          due.stage
        ),
        shardId,
        // Keyed on when the spell began, so activity re-arms it and the same
        // spell can never alert twice at the same stage.
        dedupeKey: `quiet:${shardId}:${lastTouched(shard)}:${due.stage}`,
      });

      if (result.recorded) return true;
      // Already told about this one: try their next goal. Any other refusal
      // (alerts switched off, an error) applies to all of them.
      if (result.reason !== "duplicate") return false;
    }
    return false;
  });

  return results.filter(Boolean).length;
}
