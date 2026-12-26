/** When the daily reminder may go out, and when the evening one is one too many. */

export const DEFAULT_REMINDER_HOUR = 8;
/** The last hour on offer is the evening check's own hour, so it never comes first. */
const EARLIEST = 5;
const LATEST = 20;
/** A reminder from here on is already an evening one. */
const EVENING_FROM = 17;

export const isReminderHour = (hour: unknown): hour is number =>
  Number.isInteger(hour) && (hour as number) >= EARLIEST && (hour as number) <= LATEST;

/** Is it this person's reminder time? */
export const isTheirHour = (localHourNow: number, reminderHour?: number | null) =>
  localHourNow === (isReminderHour(reminderHour) ? reminderHour : DEFAULT_REMINDER_HOUR);

export const remindedThisEvening = (reminderHour: number | null | undefined, sentToday: boolean) =>
  sentToday && isReminderHour(reminderHour) && reminderHour >= EVENING_FROM;
