import { describe, expect, it, vi } from "vitest";

const seen = new Date("2026-12-23T10:00:00Z");
const rows = [{ friend: { _id: "f1", username: "ada", lastActive: seen, email: "ada@example.com" }, acceptedAt: seen }];

vi.mock("../../Helpers/Cache.js", () => ({
  cache: { getOrSet: vi.fn() },
  cacheKeys: { userFriendships: () => "k" },
  cacheInvalidate: {},
}));
vi.mock("./XP.js", () => ({ checkAchievements: vi.fn() }));

import { cache } from "../../Helpers/Cache.js";
import friendship from "./Friendship.js";

const ask = async (value: unknown) => {
  vi.mocked(cache.getOrSet).mockResolvedValue(value as any);
  return (await (friendship as any).Query.getFriends(null, {}, { id: "me" })).friends[0];
};

describe("getFriends", () => {
  it("sends the same date whether or not the row came from the cache", async () => {
    const fresh = await ask(rows);
    const cached = await ask(JSON.parse(JSON.stringify(rows)));
    expect(fresh.lastActive).toBe(String(seen.getTime()));
    expect(cached).toEqual(fresh);
  });

  it("never sends a friend's email", async () => {
    expect((await ask(rows)).email).toBeNull();
  });
});
