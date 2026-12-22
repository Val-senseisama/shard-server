import { Schema, model, Types } from "mongoose";

/** What the user wrote at the end of a week. The numbers are recomputed on read. */
export interface WeeklyReviewDoc {
  userId: Types.ObjectId;
  /** The Monday, `YYYY-MM-DD`, in the user's own timezone. */
  weekStart: string;
  /** The one thing they want to do differently. Shown back a week later. */
  change?: string;
  /** Pro: a short reading of the week, generated once. */
  reading?: string;
}

const schema = new Schema<WeeklyReviewDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    weekStart: { type: String, required: true },
    change: String,
    reading: String,
  },
  { timestamps: true }
);
schema.index({ userId: 1, weekStart: 1 }, { unique: true });

export default model<WeeklyReviewDoc>("WeeklyReview", schema);
