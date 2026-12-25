/**
 * Lesson lengths, read from the pasted text itself.
 *
 * The model that finds the sections is told not to report lengths, because it
 * makes numbers up. Without them every lesson counted as a few minutes, and a
 * four-hour course was planned as forty. So they are parsed here instead.
 */

const MAX_SECONDS = 12 * 3600;
const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,3}:[0-5]\d`;
const UNIT = String.raw`(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)`;
const WORDS = String.raw`\d+(?:\.\d+)?\s*${UNIT}(?:\s*(?:,|and)?\s*\d+\s*${UNIT})*`;
const LENGTH = `(?:${CLOCK}|${WORDS})`;

const ONLY = new RegExp(`^[([]?\\s*(${LENGTH})\\s*[)\\]]?$`, "i");
const BRACKETED = new RegExp(`\\s*[([]\\s*(${LENGTH})\\s*[)\\]]\\s*$`, "i");
/** After a dash, bullet, pipe, tab or wide gap. */
const SEPARATED = new RegExp(`(?:\\s+[-–—|·•]\\s*|\\s*\\t\\s*|\\s{2,})(${LENGTH})\\s*$`, "i");
/** "Intro 05:12". Only with a leading zero or hours, so "John 3:16" stays a title. */
const TRAILING_CLOCK = /\s+(0\d:[0-5]\d|\d{1,2}:[0-5]\d:[0-5]\d)\s*$/;

/** Labels course pages print between a lesson's title and its length. */
const LABEL = /^(preview|start|play|video|lecture|reading|quiz|article)$/i;

function toSeconds(text: string): number | undefined {
  let total = 0;
  if (text.includes(":")) {
    for (const part of text.split(":")) total = total * 60 + Number(part);
  } else {
    for (const [, n, unit] of text.matchAll(/(\d+(?:\.\d+)?)\s*(h|m|s)/gi)) {
      total += Number(n) * { h: 3600, m: 60, s: 1 }[unit.toLowerCase() as "h" | "m" | "s"];
    }
  }
  return total > 0 && total <= MAX_SECONDS ? Math.round(total) : undefined;
}

/** Splits "Loops (24:00)" into its title and length. */
export function splitDuration(line: string): { title: string; seconds?: number } {
  for (const pattern of [BRACKETED, SEPARATED, TRAILING_CLOCK]) {
    const match = line.match(pattern);
    const seconds = match && toSeconds(match[1]);
    const title = match ? line.slice(0, match.index).trim() : "";
    if (seconds && title) return { title, seconds };
  }
  return { title: line.trim() };
}

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Finds each title's line in the text, in order, and takes the length on that
 * line or on its own just below. A title that can't be found gets no length.
 */
export function readDurations(
  text: string,
  titles: string[]
): { title: string; seconds?: number }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const keys = lines.map((l) => key(splitDuration(l).title));
  let from = 0;

  return titles.map((raw) => {
    const own = splitDuration(raw);
    const wanted = key(own.title);
    if (!wanted) return own;

    // Exact first, or with only its number in front; "Loops" must not match "Loops practice".
    const at = keys.findIndex(
      (k, i) => i >= from && (k === wanted || (k.endsWith(wanted) && /^(lecture|lesson|video)?\d+$/.test(k.slice(0, -wanted.length))))
    );
    if (at < 0) return own;
    from = at + 1;

    let seconds = own.seconds ?? splitDuration(lines[at]).seconds;
    for (let i = at + 1; !seconds && i < lines.length; i++) {
      const line = lines[i].trim();
      const alone = line.match(ONLY);
      if (alone) seconds = toSeconds(alone[1]);
      if (alone || !LABEL.test(line)) break;
    }
    return { title: own.title, seconds };
  });
}
