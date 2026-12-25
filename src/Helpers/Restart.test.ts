import { describe, expect, it } from "vitest";
import { planRestart, type RestartInput } from "./Restart.js";

const DAY = 86_400_000;
const H9 = 9 * 3_600_000;
const T0 = Date.UTC(2026, 11, 24, 23); // Fri 25 Dec, midnight in UTC+1
const at = (day: number) => T0 + day * DAY + H9;
const dayOf = (ms: number) => Math.floor((ms - T0) / DAY);
const late = (n: number, shardId = "a", day = -6) =>
  Array.from({ length: n }, (_, i) => ({ key: `${shardId}${i}`, shardId, due: at(day) }));
const plan = (over: Partial<RestartInput>) =>
  planRestart({ tasks: [], booked: [], todayStart: T0, weekday: 5, workingDays: [1, 2, 3, 4, 5], maxPerDay: 4, ...over });

describe("planRestart", () => {
  it("spreads a pile over working days, within the daily limit and in order", () => {
    const moves = plan({ tasks: late(10) });
    expect(moves.map((m) => m.key)).toEqual(late(10).map((t) => t.key));
    // Friday, then Monday and Tuesday: the weekend is skipped.
    expect(moves.map((m) => dayOf(m.to))).toEqual([0, 0, 0, 0, 3, 3, 3, 3, 4, 4]);
  });

  it("keeps the time of day", () => {
    expect((plan({ tasks: late(1) })[0].to - T0) % DAY).toBe(H9);
  });

  it("leaves work that isn't late where it is when there's room", () => {
    const moves = plan({ tasks: [...late(2), { key: "next", shardId: "a", due: at(5) }] });
    expect(moves.map((m) => m.key)).toEqual(["a0", "a1"]);
  });

  it("pushes later work back instead of letting it jump the queue", () => {
    const moves = plan({ tasks: [...late(6), { key: "next", shardId: "a", due: at(0) }] });
    const next = moves.find((m) => m.key === "next")!;
    expect(dayOf(next.to)).toBe(3);
    expect(next.wasLate).toBe(false);
  });

  it("counts other quests towards the daily limit", () => {
    const moves = plan({ tasks: late(2), booked: [at(0), at(0), at(0)] });
    expect(moves.map((m) => dayOf(m.to))).toEqual([0, 3]);
  });

  it("shares days between two late quests", () => {
    const moves = plan({ tasks: [...late(3, "a"), ...late(3, "b")] });
    expect(moves.map((m) => dayOf(m.to))).toEqual([0, 0, 0, 0, 3, 3]);
  });

  it("leaves a future weekend task the user chose alone", () => {
    expect(plan({ tasks: [{ key: "sat", shardId: "a", due: at(1) }] })).toEqual([]);
  });

  it("copes with Sunday saved as 7, and with no working days", () => {
    expect(dayOf(plan({ tasks: late(1), workingDays: [7] })[0].to)).toBe(2);
    expect(dayOf(plan({ tasks: late(1), workingDays: [] })[0].to)).toBe(0);
  });
});
