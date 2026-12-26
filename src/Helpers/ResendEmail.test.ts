import { describe, it, expect, vi } from "vitest";

vi.mock("resend", () => ({ Resend: class {} }));
vi.mock("../models/User.js", () => ({ User: {} }));
vi.mock("../models/NotificationPreferences.js", () => ({ default: {} }));

import { renderEmail } from "./ResendEmail.js";

const BAD = `<a href="https://evil.test">x</a>`;
const TYPES = ["friend_request", "shard_invite", "shard_update", "quest_deadline", "message", "achievement", "evening_checkin"];

describe("renderEmail", () => {
  it.each(TYPES)("never lets user text become HTML in %s", (type) => {
    const data = { actorName: BAD, shardTitle: BAD, miniGoalTitle: BAD, achievementName: BAD, message: BAD, deadline: BAD };
    for (const d of [data, { message: BAD }]) {
      expect(renderEmail(type, BAD, d).html).not.toContain("evil.test\">");
    }
  });

  it("keeps the subject as plain text on one line", () => {
    expect(renderEmail("evening_checkin", "Val", { message: `"Q&A"\r\nBcc: x` }).subject).toBe('"Q&A" Bcc: x');
  });
});
