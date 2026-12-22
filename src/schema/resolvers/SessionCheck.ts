import { Types } from "mongoose";
import MiniGoal from "../../models/MiniGoal.js";
import SessionCheck from "../../models/SessionCheck.js";
import Shard from "../../models/Shard.js";
import { User } from "../../models/User.js";
import WeeklyReview from "../../models/WeeklyReview.js";
import { checkAIUsage, trackAIUsage } from "../../Helpers/AIHelper.js";
import { moderate } from "../../Helpers/ContentModerator.js";
import { TRIAL_PROJECTION, tierOf, upgradeError } from "../../Helpers/Entitlements.js";
import { logError, ThrowError } from "../../Helpers/Helpers.js";
import {
  dayOfWeek,
  generateCheck,
  nextReview,
  previousWeek,
  readWeek,
  reviewWeekStart,
  weekEnd,
  type WeekGoal,
} from "../../Helpers/SessionCheck.js";
import { logEvent } from "../../Helpers/Telemetry.js";
import { dateKeyInZone } from "../../Helpers/Timezone.js";

const MAX_NOTE = 1000;
const REVIEW_BATCH = 10;
/** Bounds the tail for Pro, who aren't limited by credits. */
const DAILY_CHECKS = 40;

/** A question as the app may see it: never with the answer. */
const publicQuestion = (check: any, question: any) => ({
  id: question._id.toString(),
  checkId: check._id.toString(),
  goalTitle: check.goalTitle,
  taskTitle: check.taskTitle,
  q: question.q,
  options: question.options,
});

const publicCheck = (check: any) => ({
  id: check._id.toString(),
  kind: check.kind,
  feedback: check.feedback,
  nextStep: check.nextStep ?? null,
  questions: check.questions.map((q: any) => publicQuestion(check, q)),
});

async function buildWeek(userId: string) {
  const user = (await User.findById(userId).select(`timezone ${TRIAL_PROJECTION}`).lean()) as any;
  const tz = user?.timezone as string | undefined;
  const today = dateKeyInZone(new Date(), tz);
  const weekStart = reviewWeekStart(today);
  const end = weekEnd(weekStart);
  const inWeek = (d?: Date | null) => {
    if (!d) return false;
    const key = dateKeyInZone(new Date(d), tz);
    return key >= weekStart && key <= end;
  };

  const weekday = (d: Date) => dayOfWeek(dateKeyInZone(new Date(d), tz));

  const shards = (await Shard.find({ owner: userId }).select("title").lean()) as any[];
  const from = new Date(Date.parse(`${weekStart}T00:00:00Z`) - 86_400_000);
  const to = new Date(Date.parse(`${end}T00:00:00Z`) + 2 * 86_400_000);
  const [miniGoals, checks, reviews] = await Promise.all([
    MiniGoal.find({ shardId: { $in: shards.map((s) => s._id) } })
      .select("shardId tasks.title tasks.completed tasks.completedAt tasks.dueDate tasks.deleted")
      .lean(),
    SessionCheck.find({ userId, createdAt: { $gte: from, $lt: to } })
      .select("note createdAt")
      .sort({ createdAt: -1 })
      .lean(),
    WeeklyReview.find({ userId, weekStart: { $in: [weekStart, previousWeek(weekStart)] } }).lean(),
  ]);

  const byShard = new Map<string, WeekGoal>(
    shards.map((s) => [s._id.toString(), { title: s.title, done: 0, missed: 0, doneTasks: [], missedTasks: [] }])
  );
  for (const mg of miniGoals as any[]) {
    const goal = byShard.get(mg.shardId.toString());
    if (!goal) continue;
    for (const t of mg.tasks ?? []) {
      if (t.deleted) continue;
      if (t.completed) {
        if (inWeek(t.completedAt)) {
          goal.done++;
          goal.doneTasks.push(`${weekday(t.completedAt)}: ${t.title}`);
        }
        // Due today isn't missed yet.
      } else if (inWeek(t.dueDate) && dateKeyInZone(new Date(t.dueDate), tz) < today) {
        goal.missed++;
        goal.missedTasks.push(`${weekday(t.dueDate)}: ${t.title}`);
      }
    }
  }

  const goals = [...byShard.values()]
    .filter((g) => g.done + g.missed > 0)
    .sort((a, b) => b.done - a.done);
  const current = reviews.find((r) => r.weekStart === weekStart);
  return {
    user,
    notes: (checks as any[]).filter((c) => inWeek(c.createdAt)).map((c) => c.note as string),
    review: {
      weekStart,
      weekEnd: end,
      done: goals.reduce((n, g) => n + g.done, 0),
      missed: goals.reduce((n, g) => n + g.missed, 0),
      goals,
      change: current?.change ?? null,
      lastChange: reviews.find((r) => r.weekStart !== weekStart)?.change ?? null,
      reading: current?.reading ?? null,
    },
  };
}

export default {
  Query: {
    /** Questions due now, across every goal. */
    async getDueQuestions(_: any, __: any, context: any) {
      if (!context.id) ThrowError("Please login to continue.");
      const now = new Date();
      const userId = new Types.ObjectId(context.id);
      const rows = await SessionCheck.aggregate([
        { $match: { userId, "questions.dueAt": { $lte: now } } },
        { $unwind: "$questions" },
        { $match: { "questions.dueAt": { $lte: now } } },
        { $sort: { "questions.dueAt": 1 } },
        { $project: { goalTitle: 1, taskTitle: 1, question: "$questions" } },
      ]);
      return {
        total: rows.length,
        questions: rows.slice(0, REVIEW_BATCH).map((r) => publicQuestion(r, r.question)),
      };
    },

    async getWeeklyReview(_: any, __: any, context: any) {
      if (!context.id) ThrowError("Please login to continue.");
      return (await buildWeek(context.id)).review;
    },
  },

  Mutation: {
    async startSessionCheck(
      _: any,
      { shardId, miniGoalId, taskIndex, note }: {
        shardId: string; miniGoalId: string; taskIndex: number; note: string;
      },
      context: any
    ) {
      if (!context.id) ThrowError("Please login to continue.");
      const userId: string = context.id;
      const said = note.trim().slice(0, MAX_NOTE);
      if (said.length < 10) {
        return { success: false, message: "Write a little more, so there's something to work with." };
      }
      const mod = moderate(said, "goal");
      if (!mod.allowed) {
        return { success: false, message: mod.crisisMessage || mod.reason || "That can't be used here." };
      }

      const [shard, miniGoal, user, today] = await Promise.all([
        Shard.findById(shardId).select("title owner participants").lean() as Promise<any>,
        MiniGoal.findById(miniGoalId).select("shardId title tasks").lean() as Promise<any>,
        User.findById(userId).select(TRIAL_PROJECTION).lean() as Promise<any>,
        SessionCheck.countDocuments({ userId, createdAt: { $gte: new Date(Date.now() - 86_400_000) } }),
      ]);
      const task = miniGoal?.tasks?.[taskIndex];
      const mayUse =
        shard &&
        (shard.owner.toString() === userId ||
          shard.participants.some(
            (p: any) => p.user.toString() === userId && p.role === "collaborator"
          ));
      if (!mayUse || miniGoal?.shardId.toString() !== shardId || !task || task.deleted) {
        return { success: false, message: "Task not found." };
      }
      if (!task.completed) return { success: false, message: "Finish the task first." };
      if (today >= DAILY_CHECKS) {
        return { success: false, message: "That's plenty for one day. Come back tomorrow." };
      }

      const tier = tierOf(user);
      if (!(await checkAIUsage(userId, tier)).canProceed) {
        return upgradeError("You've used this month's free AI credits. Pro makes these unlimited.");
      }

      let made;
      try {
        made = await generateCheck({
          goal: shard.title,
          section: miniGoal.title,
          task: task.title,
          note: said,
        });
      } catch (error) {
        logError("startSessionCheck", error);
      }
      // Nothing is charged for a failure.
      if (!made) return { success: false, message: "That didn't work. Please try again." };
      if (!(await trackAIUsage(userId, tier))) {
        return upgradeError("You've used this month's free AI credits. Pro makes these unlimited.");
      }

      const now = new Date();
      const check = await SessionCheck.create({
        userId,
        shardId,
        miniGoalId,
        taskIndex,
        goalTitle: shard.title,
        taskTitle: task.title,
        note: said,
        ...made,
        // Due at once: a quiz abandoned halfway turns up in review.
        questions: made.questions.map((q) => ({ ...q, box: -1, dueAt: now })),
      });
      logEvent({ name: "session_check", userId, tier, props: { kind: made.kind } });
      return { success: true, message: "Ready.", check: publicCheck(check) };
    },

    /** Used for the first answer and for every later review. */
    async answerQuestion(
      _: any,
      { checkId, questionId, choice }: { checkId: string; questionId: string; choice: number },
      context: any
    ) {
      if (!context.id) ThrowError("Please login to continue.");
      const check = (await SessionCheck.findOne({ _id: checkId, userId: context.id }).lean()) as any;
      const question = check?.questions.find((q: any) => q._id.toString() === questionId);
      // -1 is "I'm not sure": counted as missed, so a lucky guess can't hide a gap.
      if (!question || choice < -1 || choice >= question.options.length) {
        return { success: false, message: "Question not found." };
      }

      const correct = choice === question.answer;
      const next = nextReview(question.box, correct);
      // Only a question that is due moves, and only once: matching on the old
      // `dueAt` makes a double tap or a retry harmless.
      if (question.dueAt && new Date(question.dueAt).getTime() <= Date.now()) {
        await SessionCheck.updateOne(
          { _id: checkId, questions: { $elemMatch: { _id: question._id, dueAt: question.dueAt } } },
          {
            $set: {
              "questions.$.box": next.box,
              "questions.$.dueAt": next.dueAt,
              "questions.$.lastCorrect": correct,
            },
          }
        );
      }
      return {
        success: true,
        message: correct ? "Right." : "Not quite.",
        correct,
        answer: question.answer,
        why: question.why,
      };
    },

    /** The user says a question is wrong or useless. It never comes back. */
    async dropQuestion(
      _: any,
      { checkId, questionId }: { checkId: string; questionId: string },
      context: any
    ) {
      if (!context.id) ThrowError("Please login to continue.");
      const { matchedCount } = await SessionCheck.updateOne(
        { _id: checkId, userId: context.id, "questions._id": questionId },
        { $set: { "questions.$.dueAt": null } }
      );
      if (!matchedCount) return { success: false, message: "Question not found." };
      logEvent({ name: "question_dropped", userId: context.id, props: { checkId, questionId } });
      return { success: true, message: "Removed." };
    },

    async setWeeklyChange(_: any, { change }: { change: string }, context: any) {
      if (!context.id) ThrowError("Please login to continue.");
      const said = change.trim().slice(0, 200);
      const mod = said ? moderate(said, "goal") : { allowed: true };
      if (!mod.allowed) {
        return { success: false, message: (mod as any).crisisMessage || (mod as any).reason || "That can't be used here." };
      }
      const user = (await User.findById(context.id).select("timezone").lean()) as any;
      const weekStart = reviewWeekStart(dateKeyInZone(new Date(), user?.timezone));
      await WeeklyReview.updateOne(
        { userId: context.id, weekStart },
        { $set: { change: said } },
        { upsert: true }
      );
      return { success: true, message: "Saved." };
    },

    /** Pro. Generated once a week, then kept. */
    async readMyWeek(_: any, __: any, context: any) {
      if (!context.id) ThrowError("Please login to continue.");
      const { user, notes, review } = await buildWeek(context.id);
      if (tierOf(user) !== "pro") {
        return upgradeError("A written reading of your week is part of Pro.");
      }
      if (review.reading) return { success: true, message: "Ready.", reading: review.reading };
      if (review.done + review.missed === 0) {
        return { success: false, message: "There's nothing in this week to read yet." };
      }

      let reading: string | null = null;
      try {
        reading = await readWeek({
          goals: review.goals.slice(0, 10).map((g) => ({
            ...g,
            doneTasks: g.doneTasks.slice(0, 10),
            missedTasks: g.missedTasks.slice(0, 10),
          })),
          notes: notes.slice(0, 10).map((n) => n.slice(0, 300)),
          lastChange: review.lastChange ?? undefined,
        });
      } catch (error) {
        logError("readMyWeek", error);
      }
      if (!reading) return { success: false, message: "That didn't work. Please try again." };
      await WeeklyReview.updateOne(
        { userId: context.id, weekStart: review.weekStart },
        { $set: { reading } },
        { upsert: true }
      );
      return { success: true, message: "Ready.", reading };
    },
  },
};
