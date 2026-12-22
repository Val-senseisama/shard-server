import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../models/Shard.js", () => ({ default: { find: vi.fn() } }));
vi.mock("../models/MiniGoal.js", () => ({ default: { find: vi.fn() } }));
vi.mock("../models/User.js", () => ({ User: { find: vi.fn() } }));
vi.mock("../models/Friendship.js", () => ({ default: { find: vi.fn() } }));
vi.mock("./Notify.js", () => ({ notify: vi.fn() }));

import Shard from "../models/Shard.js";
import MiniGoal from "../models/MiniGoal.js";
import { User } from "../models/User.js";
import Friendship from "../models/Friendship.js";
import { notify } from "./Notify.js";
import { hasMissedWork, quietStage, sendPartnerAlerts } from "./PartnerAlerts.js";

const NOW = new Date("2026-12-22T18:20:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const lean = (docs: any) => ({ select: () => ({ lean: async () => docs }) }) as any;

const shard = (over: any = {}) => ({
  _id: "s1",
  title: "Half marathon",
  owner: "owner",
  participants: [{ user: "partner", role: "accountability_partner" }],
  status: "active",
  questType: "standard",
  lastActivityAt: daysAgo(3),
  ...over,
});
const missed = { completed: false, dueDate: daysAgo(2) };

function world({ shards = [shard()], tasks = [missed] as any[], friends = ["accepted", "accepted"] } = {}) {
  vi.mocked(Shard.find).mockReturnValue(lean(shards));
  vi.mocked(MiniGoal.find).mockReturnValue(lean(shards.map((s) => ({ shardId: s._id, tasks }))));
  vi.mocked(User.find).mockReturnValue(lean([{ _id: "owner", username: "Ada" }]));
  vi.mocked(Friendship.find).mockReturnValue(lean(friends.map((status) => ({ status }))));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(notify).mockResolvedValue({ delivered: true, recorded: true });
});

describe("quietStage", () => {
  it.each([
    [2, null],
    [3, 1],
    [6, 1],
    [7, 2],
    [13, 2],
    [14, null], // long-dead goals stay silent
    [200, null],
  ])("%i quiet days → stage %s", (days, stage) => {
    expect(quietStage(shard({ lastActivityAt: daysAgo(days) }), NOW)?.stage ?? null).toBe(stage);
  });

  it.each(["paused", "completed", "expired", "abandoned"])("never alerts on a %s goal", (status) => {
    expect(quietStage(shard({ status }), NOW)).toBeNull();
  });

  it("ignores a goal that hasn't started", () => {
    expect(quietStage(shard({ timeline: { startDate: daysAgo(-5) } }), NOW)).toBeNull();
  });

  it("gives a weekly habit two weeks", () => {
    const weekly = { questType: "habit", cadence: "weekly" };
    expect(quietStage(shard({ ...weekly, lastActivityAt: daysAgo(13) }), NOW)).toBeNull();
    expect(quietStage(shard({ ...weekly, lastActivityAt: daysAgo(14) }), NOW)?.stage).toBe(1);
  });
});

describe("hasMissedWork", () => {
  it("is false when nothing was due — a Saturday-only plan midweek", () => {
    expect(hasMissedWork(shard(), [{ dueDate: daysAgo(-2) }], NOW)).toBe(false);
  });
  it("ignores done, deleted, undated and due-today tasks", () => {
    const tasks = [
      { ...missed, completed: true },
      { ...missed, deleted: true },
      { completed: false },
      { completed: false, dueDate: daysAgo(0.5) },
    ];
    expect(hasMissedWork(shard(), tasks, NOW)).toBe(false);
  });
  it("is true for an open task past its date", () => {
    expect(hasMissedWork(shard(), [missed], NOW)).toBe(true);
  });
});

describe("sendPartnerAlerts", () => {
  it("tells the partner who went quiet, on what, for how long", async () => {
    world();
    expect(await sendPartnerAlerts(["partner"], NOW)).toBe(1);
    const sent = vi.mocked(notify).mock.calls[0][0];
    expect(sent).toMatchObject({ userId: "partner", kind: "partner_progress", shardId: "s1" });
    expect(sent.title).toContain("Ada");
    expect(sent.body).toContain("Half marathon");
    expect(sent.body).toContain("3 days");
  });

  it("never names the owner of an anonymous goal", async () => {
    world({ shards: [shard({ isAnonymous: true })] });
    await sendPartnerAlerts(["partner"], NOW);
    expect(JSON.stringify(vi.mocked(notify).mock.calls[0][0])).not.toContain("Ada");
  });

  it("stays silent when nothing was missed", async () => {
    world({ tasks: [{ dueDate: daysAgo(-2) }] });
    expect(await sendPartnerAlerts(["partner"], NOW)).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it.each([[[]], [["pending"]], [["accepted", "blocked"]]])(
    "does not report on someone who is no longer a friend (%j)",
    async (friends) => {
      world({ friends: friends as string[] });
      expect(await sendPartnerAlerts(["partner"], NOW)).toBe(0);
      expect(notify).not.toHaveBeenCalled();
    }
  );

  it("does not alert collaborators", async () => {
    world({ shards: [shard({ participants: [{ user: "partner", role: "collaborator" }] })] });
    expect(await sendPartnerAlerts(["partner"], NOW)).toBe(0);
  });

  it("sends one alert per partner, worst goal first", async () => {
    world({ shards: [shard(), shard({ _id: "s2", lastActivityAt: daysAgo(8) })] });
    await sendPartnerAlerts(["partner"], NOW);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notify).mock.calls[0][0].shardId).toBe("s2");
  });

  it("moves on to the next goal when the first was already sent", async () => {
    world({ shards: [shard(), shard({ _id: "s2", lastActivityAt: daysAgo(8) })] });
    vi.mocked(notify).mockResolvedValueOnce({ delivered: false, recorded: false, reason: "duplicate" });
    expect(await sendPartnerAlerts(["partner"], NOW)).toBe(1);
    expect(vi.mocked(notify).mock.calls[1][0].shardId).toBe("s1");
  });

  it("re-arms once the owner has been active again", async () => {
    world();
    await sendPartnerAlerts(["partner"], NOW);
    world({ shards: [shard({ lastActivityAt: daysAgo(4) })] });
    await sendPartnerAlerts(["partner"], NOW);
    const [a, b] = vi.mocked(notify).mock.calls.map((c) => c[0].dedupeKey);
    expect(a).not.toBe(b);
  });
});
