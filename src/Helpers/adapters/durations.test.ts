import { describe, expect, it } from "vitest";
import { readDurations, splitDuration } from "./durations.js";

const secs = (text: string, titles: string[]) => readDurations(text, titles).map((d) => d.seconds);

describe("splitDuration", () => {
  it.each([
    ["Loops (24:00)", "Loops", 1440],
    ["Loops [1:05:30]", "Loops", 3930],
    ["Loops - 12 min", "Loops", 720],
    ["Loops · 1h 20m", "Loops", 4800],
    ["Loops\t1 hr 5 min", "Loops", 3900],
    ["Loops (1.5 hours)", "Loops", 5400],
    ["Loops 05:12", "Loops", 312],
    ["Loops   12:30", "Loops", 750],
    ["Loops (1 hour and 5 minutes)", "Loops", 3900],
    ["Loops (1h20m)", "Loops", 4800],
  ])("reads %s", (line, title, seconds) => {
    expect(splitDuration(line)).toEqual({ title, seconds });
  });

  it.each(["John 3:16", "Learn loops in 10 minutes", "Chapter 12", "Python 3", "Week 1 (pages 10-20)", "Loops (0:00)", "Module (99 hours)"])(
    "leaves %s alone",
    (line) => expect(splitDuration(line)).toEqual({ title: line })
  );
});

describe("hostile text", () => {
  it.each([
    ["repeated units", "x (" + "1m ".repeat(90) + "!"],
    ["a long gap", "x" + " ".repeat(290) + "!"],
    ["tabs", "x" + "\t ".repeat(140) + "!"],
    ["one huge line", "1m ".repeat(4000)],
  ])("stays fast on %s", (_, line) => {
    const start = performance.now();
    readDurations(`${line}\n`.repeat(40), ["x", line]);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("readDurations", () => {
  it("finds lengths the model dropped from the titles", () => {
    expect(secs("Section 1: Basics\n1. Welcome (5:00)\n2. Loops (15:00)", ["Welcome", "Loops"])).toEqual([300, 900]);
  });

  it("reads a length on its own line, past a Preview label", () => {
    expect(secs("Welcome\nPreview\n05:00\nLoops\n12:30\nQuiz 1\nFiles", ["Welcome", "Loops", "Quiz 1", "Files"])).toEqual([300, 750, undefined, undefined]);
  });

  it("doesn't take a section's total for the lesson above it", () => {
    expect(secs("Files\nSection 2\n1hr 12min\nLoops (4:00)", ["Files", "Loops"])).toEqual([undefined, 240]);
  });

  it("keeps repeated titles apart", () => {
    expect(secs("Intro (2:00)\nLoops practice (9:00)\nLoops (3:00)\nIntro (4:00)", ["Intro", "Loops", "Intro"])).toEqual([120, 180, 240]);
  });

  it("skips a title that isn't in the text without losing the rest", () => {
    expect(secs("One (1:00)\nTwo (2:00)", ["One", "Made up", "Two"])).toEqual([60, undefined, 120]);
  });
});
