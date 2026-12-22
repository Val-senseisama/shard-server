import { Schema, model, Types } from "mongoose";

export interface CheckQuestion {
  _id: Types.ObjectId;
  q: string;
  options: string[];
  answer: number;
  why: string;
  /** Position in REVIEW_DAYS; -1 until first answered. */
  box: number;
  /** When to ask it next; null once it has been remembered enough times. */
  dueAt: Date | null;
  lastCorrect?: boolean;
}

/** One "what did you just do or learn?" and what came back. */
export interface SessionCheckDoc {
  userId: Types.ObjectId;
  shardId: Types.ObjectId;
  miniGoalId: Types.ObjectId;
  taskIndex: number;
  goalTitle: string;
  taskTitle: string;
  /** Private to the writer: never shown to partners or collaborators. */
  note: string;
  kind: "quiz" | "reflect";
  feedback: string;
  nextStep?: string;
  questions: CheckQuestion[];
  createdAt: Date;
}

const schema = new Schema<SessionCheckDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shardId: { type: Schema.Types.ObjectId, ref: "Shard", required: true },
    miniGoalId: { type: Schema.Types.ObjectId, ref: "MiniGoal", required: true },
    taskIndex: { type: Number, required: true },
    goalTitle: { type: String, required: true },
    taskTitle: { type: String, required: true },
    note: { type: String, required: true },
    kind: { type: String, enum: ["quiz", "reflect"], required: true },
    feedback: { type: String, default: "" },
    nextStep: String,
    questions: [
      {
        q: { type: String, required: true },
        options: { type: [String], required: true },
        answer: { type: Number, required: true },
        why: { type: String, default: "" },
        box: { type: Number, default: -1 },
        dueAt: { type: Date, default: null },
        lastCorrect: Boolean,
      },
    ],
  },
  { timestamps: true }
);
schema.index({ userId: 1, "questions.dueAt": 1 });
schema.index({ userId: 1, createdAt: -1 });

export default model<SessionCheckDoc>("SessionCheck", schema);
