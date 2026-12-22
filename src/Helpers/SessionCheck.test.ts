import { describe, it, expect } from "vitest";
import { CARE, keepAgreed, nextReview, parseCheck, reviewWeekStart, shuffleOptions, weekEnd } from "./SessionCheck.js";

const now = new Date("2026-12-22T10:00:00Z");
const days = (d: Date | null) => d && (d.getTime() - now.getTime()) / 86_400_000;
const q = (over = {}) => ({ q: "Why?", options: ["a", "b", "c", "d"], answer: 2, why: "Because.", ...over });
const quiz = (...questions: any[]) => JSON.stringify({ kind: "quiz", feedback: "ok", questions });

describe("nextReview", () => {
  it.each([
    [-1, false, 1], // missed first time → tomorrow
    [-1, true, 7], // known first time → a week
    [0, true, 3],
    [2, true, 16],
    [3, false, 1], // forgetting always restarts
  ])("box %i, correct %s → %i days", (box, correct, expected) => {
    expect(days(nextReview(box, correct, now).dueAt)).toBe(expected);
  });
  it("retires a question once it has been remembered enough", () => {
    expect(nextReview(4, true, now).dueAt).toBeNull();
  });
});

describe("parseCheck", () => {
  it("keeps valid questions and drops broken ones", () => {
    const r = parseCheck(
      quiz(q(), q({ answer: 4 }), q({ options: ["a", "b"] }), q({ options: ["a", "a", "b", "c"] }), q({ answer: "2" }))
    );
    expect(r?.questions).toHaveLength(1);
  });
  it("never returns more than five", () => {
    expect(parseCheck(quiz(q(), q(), q(), q(), q(), q()))?.questions).toHaveLength(5);
  });
  it.each(["", "not json", "[]", quiz(q({ answer: -1 })), '{"kind":"reflect","feedback":""}'])(
    "rejects an unusable reply: %s",
    (raw) => expect(parseCheck(raw)).toBeNull()
  );
  it("accepts a reflection", () => {
    expect(parseCheck('{"kind":"reflect","feedback":"Good call.","nextStep":"Go earlier."}')).toMatchObject({
      kind: "reflect",
      nextStep: "Go earlier.",
      questions: [],
    });
  });
});

it("adds fixed care wording when someone mentions pain", () => {
  const r = parseCheck('{"kind":"reflect","painOrIllness":true,"feedback":"Too fast.","nextStep":"Rest."}');
  expect(r?.feedback).toBe(`Too fast. ${CARE}`);
});

describe("keepAgreed", () => {
  const qs = [q(), q({ q: "Second?" }), q({ q: "Third?" })];
  it("drops a wrong key and an ambiguous question", () => {
    expect(keepAgreed(qs, [{ right: [2] }, { right: [1] }, { right: [2, 3] }])).toEqual([qs[0]]);
  });
  it.each([undefined, null, [], {}, [{ right: 2 }]])("trusts nothing it couldn't check: %j", (blind) =>
    expect(keepAgreed(qs, blind)).toEqual([])
  );
});

it("shuffling keeps the right answer right", () => {
  for (let i = 0; i < 50; i++) {
    const s = shuffleOptions(q());
    expect(s.options[s.answer]).toBe("c");
    expect([...s.options].sort()).toEqual(["a", "b", "c", "d"]);
  }
});

describe("reviewWeekStart", () => {
  it.each([
    ["2026-12-21", "2026-12-14"], // Monday looks back
    ["2026-12-23", "2026-12-14"], // Wednesday still does
    ["2026-12-24", "2026-12-21"], // Thursday turns to this week
    ["2026-12-27", "2026-12-21"], // Sunday
    ["2027-01-01", "2026-12-28"], // across a year
  ])("%s → %s", (today, monday) => expect(reviewWeekStart(today)).toBe(monday));
  it("covers seven days", () => expect(weekEnd("2026-12-28")).toBe("2027-01-03"));
});
