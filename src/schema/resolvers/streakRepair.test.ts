import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Streak repair is free for everyone.
 *
 * It was Pro-only for a while, against the rule that recovery is never a paid
 * feature and against what the store listing promises. These tests exist so the
 * paywall can't quietly come back.
 */

vi.mock("../../models/User.js", () => ({
  User: { findById: vi.fn(), findByIdAndUpdate: vi.fn(async () => ({})) },
}));
vi.mock("../../models/Shard.js", () => ({
  default: { find: vi.fn(), countDocuments: vi.fn() },
}));
vi.mock("../../models/MiniGoal.js", () => ({
  default: { aggregate: vi.fn(), countDocuments: vi.fn() },
}));
vi.mock("../../models/Friendship.js", () => ({ default: { countDocuments: vi.fn() } }));
vi.mock("../../Helpers/Cache.js", () => ({
  cache: { getOrSet: vi.fn(async (_k: string, f: () => any) => f()), del: vi.fn() },
  cacheKeys: {},
  cacheInvalidate: { user: vi.fn(), shard: vi.fn(), shardList: vi.fn() },
}));
vi.mock("../../Helpers/Notify.js", () => ({
  notify: vi.fn(async () => ({})),
  notifyStreakProgress: vi.fn(async () => ({})),
}));
vi.mock("../../Helpers/Telemetry.js", () => ({ logEvent: vi.fn() }));
vi.mock("../../Helpers/Helpers.js", async (orig) => {
  const actual: any = await orig();
  return { ...actual, SaveAuditTrail: vi.fn(), logError: vi.fn() };
});
vi.mock("../../Helpers/Streak.js", () => ({
  recordActivity: vi.fn(),
  getStreak: vi.fn(),
  xpMultiplierFor: vi.fn(() => 1),
  repairStreak: vi.fn(async () => ({
    success: true,
    message: "Your 23-day streak is back.",
    restored: 23,
  })),
}));

import { User } from "../../models/User.js";
import { repairStreak as repairStreakHelper } from "../../Helpers/Streak.js";
import XPResolvers from "./XP.js";

const USER = "507f1f77bcf86cd799439011";
const ctx = { id: USER };

const lean = (doc: any) => ({ select: () => lean(doc), lean: () => Promise.resolve(doc) }) as any;

/** A free user sitting on a full stock of freeze tokens. */
function freeUser(overrides: any = {}) {
  return { subscriptionTier: "free", streakFreezeTokens: 3, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repairStreakHelper).mockResolvedValue({
    success: true,
    message: "Your 23-day streak is back.",
    restored: 23,
  });
});

describe("repairStreak — free for everyone", () => {
  it.each([
    ["free", freeUser()],
    ["free with no freeze tokens", freeUser({ streakFreezeTokens: 0 })],
    ["pro", { subscriptionTier: "pro", streakFreezeTokens: 3 }],
  ])("repairs for a %s user", async (_label, user) => {
    vi.mocked(User.findById).mockReturnValue(lean(user));

    const res: any = await (XPResolvers as any).Mutation.repairStreak({}, {}, ctx);

    expect(res.success).toBe(true);
    expect(res.restored).toBe(23);
    expect(res.needsUpgrade).toBeFalsy();
    expect(repairStreakHelper).toHaveBeenCalledWith(USER);
    // Freeze tokens are a separate mechanic; a repair must not spend one.
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("passes on a refusal from outside the repair window without a paywall", async () => {
    vi.mocked(repairStreakHelper).mockResolvedValue({
      success: false,
      message: "Streaks can only be repaired within 2 days of breaking.",
    });

    const res: any = await (XPResolvers as any).Mutation.repairStreak({}, {}, ctx);

    expect(res.success).toBe(false);
    expect(res.needsUpgrade).toBeFalsy();
  });
});
