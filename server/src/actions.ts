// Actions for Gym Buddy AI.
//
// The profile row is the user's own data, entered in onboarding. Plans and
// meal guides are curated templates (see plans.ts) selected from that
// profile. The coach chat and photo notes run through ctx.inference with the
// profile as context — the coach never invents stats the user didn't log.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import {
GOAL_LABELS,
LEVEL_LABELS,
STYLE_LABELS,
mealPlan,
weeklyPlan,
type Goal,
type Level,
type Place,
type Style,
} from "./plans";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");

const profileShape = z.object({
  name: z.string().trim().min(1).max(60),
  gender: z.enum(["male", "female", "other"]),
  age: z.number().int().min(10).max(100),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(25).max(400),
  targetWeightKg: z.number().min(25).max(400).nullable(),
  bodyFatPct: z.number().min(2).max(70).nullable(),
  activityLevel: z.enum(["sedentary", "light", "active", "athlete"]),
  goal: z.enum(["fat_loss", "muscle_gain", "strength", "fitness"]),
  style: z.enum(["bodybuilding", "calisthenics", "olympics", "general"]),
  level: z.enum(["beginner", "intermediate", "advanced"]),
  place: z.enum(["gym", "home"]),
});

const profileResponse = profileShape.extend({
  bmi: z.number(),
  waterGoalMl: z.number(),
  proteinGoalG: z.number(),
});

type ProfileRow = typeof schema.profile.$inferSelect;

function waterGoalMl(weightKg: number): number {
  return Math.round((weightKg * 35) / 250) * 250;
}

function profileOut(row: ProfileRow) {
  const bmi = row.weightKg / Math.pow(row.heightCm / 100, 2);
  return {
    name: row.name,
    gender: row.gender,
    age: row.age,
    heightCm: row.heightCm,
    weightKg: row.weightKg,
    targetWeightKg: row.targetWeightKg,
    bodyFatPct: row.bodyFatPct,
    activityLevel: row.activityLevel,
    goal: row.goal,
    style: row.style,
    level: row.level,
    place: row.place,
    bmi: Math.round(bmi * 10) / 10,
    waterGoalMl: waterGoalMl(row.weightKg),
    proteinGoalG: Math.round(row.weightKg * 1.8),
  };
}

async function loadProfile(ctx: Ctx): Promise<ProfileRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.profile)
    .where(eq(schema.profile.id, 1))
    .limit(1);
  return rows[0] ?? null;
}

function coachSystem(p: ProfileRow): string {
  return [
    "You are Gym Buddy, a friendly AI gym trainer and buddy — encouraging like a training partner, precise like a real coach. Keep replies short (2–5 sentences) unless the user asks for a full plan. You can use light Hinglish warmth occasionally, but stay clear and useful.",
    `Athlete: ${p.name}, ${p.gender}, age ${p.age}, ${p.heightCm} cm, ${p.weightKg} kg${p.targetWeightKg ? `, target ${p.targetWeightKg} kg` : ""}. Goal: ${GOAL_LABELS[p.goal as Goal]}. Training style: ${STYLE_LABELS[p.style as Style]}. Level: ${LEVEL_LABELS[p.level as Level]}. Trains at: ${p.place}. Daily water goal: ${waterGoalMl(p.weightKg)} ml. Protein target: ~${Math.round(p.weightKg * 1.8)} g/day.`,
    "Guide meals from breakfast to dinner, hydration, workouts, exercise form, and recovery. Use budget-friendly Indian food options when suggesting meals. Safety: you are not a doctor. If the user reports pain, dizziness, or injury, tell them to stop and see a professional. Never suggest steroids or extreme diets. Never invent stats the user did not give you.",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Coach model provider seam.
//
// Every model call in this artifact goes through coachCompleteText below.
// Today it delegates to the runtime's built-in inference (ctx.inference).
// The seam is provider-ready for a future OpenAI-compatible free-tier
// router (LiteLLM / freelm-style, per the user's GitHub-repo idea): a
// server-side implementation can be swapped in here to call that router's
// chat-completions endpoint instead. Rules for that future swap:
//   - the router's API key lives only on the server — never in client code,
//     never in this repo's client bundle;
//   - free-tier routers still have rate limits, so the UI must never claim
//     "unlimited" or name a specific model/provider until one is wired
//     and tested end-to-end.
// ---------------------------------------------------------------------------

interface CoachImage {
  dataBase64: string;
  mimeType: "image/jpeg" | "image/png";
  caption: string;
}

async function coachCompleteText(
  ctx: Ctx,
  prompt: string,
  opts: { system: string; image?: CoachImage },
): Promise<string> {
  return await ctx.inference.complete(prompt, {
    system: opts.system,
    schema: z.string(),
    ...(opts.image ? { images: [opts.image] } : {}),
  });
}

// ---------------------------------------------------------------------------
// Hybrid coach: common questions get an instant answer built from the
// user's own stored numbers and standard coaching guidance — no model call,
// no waiting. Anything else goes to the real AI coach via coachCompleteText.
// If the AI call ever fails, a rule-based fallback still answers with plan
// basics instead of an error. This is a cost/latency saver, NOT "unlimited
// AI": the UI never claims unlimited anything.
// ---------------------------------------------------------------------------

function quickAnswer(message: string, p: ProfileRow): string | null {
  const m = message.toLowerCase();
  const protein = Math.round(p.weightKg * 1.8);
  const water = waterGoalMl(p.weightKg);
  const first = p.name.split(" ")[0] || p.name;

  if (/\b(hi|hello|hey|namaste|yo)\b/.test(m) && m.length < 30) {
    return `Hey ${first}! Ready when you are. Ask me about today's workout, your protein target (${protein} g/day), water (${water} ml/day), or tap any exercise's Watch button for form videos.`;
  }
  if (m.includes("thank")) {
    return `Anytime, ${first}. That's what a buddy is for — now go earn the next check-in.`;
  }
  if (
    m.includes("pain") ||
    m.includes("injur") ||
    m.includes("dizz") ||
    m.includes("hurt")
  ) {
    return "Stop the workout if something hurts, feels dizzy, or a joint feels wrong — pain is information, not weakness. Rest, and if it keeps happening, see a doctor or physio before training that movement again. I'm a training buddy, not a doctor.";
  }
  if (m.includes("protein")) {
    return `Your protein target is about ${protein} g per day (roughly 1.8 g per kg of your ${p.weightKg} kg body weight). Budget-friendly ways to hit it: eggs, milk, curd, paneer, soya chunks, dal, rajma, chana, or chicken. Spread it across your meals — your Meals tab is built around exactly this.`;
  }
  if (m.includes("water") || m.includes("hydrat") || m.includes("drink")) {
    return `Aim for about ${water} ml of water a day at your weight. Easiest system: one glass when you wake up, one with every meal, and sips through your workout. The Today tab tracks it glass by glass — pale yellow urine means you're on track.`;
  }
  if (m.includes("rest between") || m.includes("how long should i rest")) {
    return "Rest guide: 90–120 seconds after your first heavy lift of the day, 60–90 seconds for most other exercises, and 30–60 seconds for timed holds and core work. Your plan already shows a rest time next to every exercise — when your breathing is back and the last set's burn has faded, go.";
  }
  if (m.includes("sore") || m.includes("soreness") || m.includes("doms")) {
    return "Soreness 24–48 hours after a hard session (DOMS) is normal, especially on new exercises. Walk, hydrate, hit your protein, and sleep — it fades as your body adapts over 2–3 weeks. Sharp or joint pain is different: stop and get it checked.";
  }
  if (m.includes("warm up") || m.includes("warmup") || m.includes("warm-up")) {
    return "Simple 5-minute warm-up: 2 minutes of easy cardio (brisk walk, cycling, jumping jacks), then 10 bodyweight reps of movements like today's first exercise, then one light practice set before your working weight. Never load a cold muscle heavy.";
  }
  if (m.includes("sleep") || m.includes("recover")) {
    return "Recovery is where the growth actually happens: 7–9 hours of sleep, protein in every meal, and your water goal. Your rest days are in the plan on purpose — muscles are built between sessions, not during them. Log your sleep in the Watch & activity section and I'll keep it in mind.";
  }
  if (
    m.includes("skip") ||
    m.includes("motivat") ||
    m.includes("lazy") ||
    m.includes("give up") ||
    m.includes("tired today")
  ) {
    return `${first}, motivation is weather — discipline is climate. Shrink the session instead of skipping it: do just the first exercise, ten honest minutes. Nine times out of ten you'll finish the whole thing, and the streak stays alive. Future you is watching.`;
  }
  if (m.includes("rest day") || m.includes("day off") || m.includes("off day")) {
    return "Rest days are training days for your nervous system: walk, stretch, eat your protein, hydrate, sleep. Your plan's rest days are placed where your muscles need them — don't trade them away, earn them.";
  }
  if (m.includes("creatine") || m.includes("whey") || m.includes("supplement")) {
    return `Food first, always: your protein target is ~${protein} g/day and real meals get you most of the way. Whey is just convenient protein, not magic; creatine monohydrate (3–5 g/day) is the one supplement with strong evidence behind it. No fat-burners, no shortcuts — and check with a doctor before starting anything new.`;
  }
  if (m.includes("stretch") || m.includes("mobility") || m.includes("flexib")) {
    return "Five minutes daily beats one long weekly session: hip openers, cat-cow, thoracic rotations, and a gentle chest/shoulder stretch cover most lifters. Move slowly, breathe into each position, never force a painful range. Your plan's mobility days have the exact flow.";
  }
  return null;
}

function fallbackAnswer(p: ProfileRow): string {
  const protein = Math.round(p.weightKg * 1.8);
  const water = waterGoalMl(p.weightKg);
  return [
    "My full AI brain is briefly out of reach, but the basics never change:",
    `• Protein: ~${protein} g/day from eggs, dal, paneer, soya, curd, milk, or chicken.`,
    `• Water: ~${water} ml/day — track it on the Today tab.`,
    "• Training: follow today's session in your plan, rest 60–120 sec between sets, stop if anything hurts.",
    "Ask me again in a bit for a personal answer — or try a quick question about protein, water, rest, soreness, warm-ups, sleep, or motivation and I'll answer instantly.",
  ].join("\n");
}

const exerciseOut = z.object({
  name: z.string(),
  sets: z.string(),
  cue: z.string(),
  rest: z.string(),
});
const dayOut = z
  .object({
    focus: z.string(),
    minutes: z.number(),
    exercises: z.array(exerciseOut),
  })
  .nullable();
const mealOut = z.object({
  slot: z.string(),
  time: z.string(),
  items: z.array(z.string()),
  note: z.string(),
});

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getProfile: defineAction({
    description: "Returns the user's Gym Buddy profile, or null before onboarding.",
    request: z.object({}),
    response: z.object({ profile: profileResponse.nullable() }),
    async handler(ctx) {
      const row = await loadProfile(ctx);
      return { profile: row ? profileOut(row) : null };
    },
  }),

  saveProfile: defineAction({
    description: "Creates or updates the user's profile from the onboarding form.",
    request: profileShape,
    response: z.object({ profile: profileResponse }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const values = { ...args, id: 1, createdAt: now, updatedAt: now };
      const existing = await loadProfile(ctx);
      if (existing) {
        await db
          .update(schema.profile)
          .set({ ...args, updatedAt: now })
          .where(eq(schema.profile.id, 1));
      } else {
        await db.insert(schema.profile).values(values);
        // The starting weight becomes the first weight-log entry so the
        // progress chart has a real baseline from day one.
        const today = now.toISOString().slice(0, 10);
        await db.insert(schema.weightLogs).values({
          date: today,
          weightKg: args.weightKg,
        });
      }
      const row = await loadProfile(ctx);
      if (!row) throw new Error("saveProfile: profile missing after save");
      ctx.invalidateQueries();
      return { profile: profileOut(row) };
    },
  }),

  getDashboard: defineAction({
    description:
      "Returns today's plan day, week plan, meals, water, streak, latest weight, and reminder settings for a given local date.",
    request: z.object({ date: dateKey, weekday: z.number().int().min(0).max(6) }),
    response: z.object({
      hasProfile: z.boolean(),
      today: dayOut,
      week: z.array(dayOut),
      meals: z.array(mealOut),
      waterMl: z.number(),
      waterGoalMl: z.number(),
      todayStatus: z.enum(["done", "skipped"]).nullable(),
      weekStatus: z.array(z.enum(["done", "skipped"]).nullable()),
      streak: z.number(),
      latestWeightKg: z.number().nullable(),
      activity: z
        .object({
          steps: z.number().nullable(),
          sleepMinutes: z.number().nullable(),
          restingHr: z.number().nullable(),
        })
        .nullable(),
      reminders: z.object({
        workoutReminder: z.boolean(),
        waterReminder: z.boolean(),
        photoReminder: z.boolean(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const p = await loadProfile(ctx);
      const reminderRows = await db
        .select()
        .from(schema.reminderSettings)
        .where(eq(schema.reminderSettings.id, 1))
        .limit(1);
      const reminders = reminderRows[0]
        ? {
            workoutReminder: reminderRows[0].workoutReminder,
            waterReminder: reminderRows[0].waterReminder,
            photoReminder: reminderRows[0].photoReminder,
          }
        : { workoutReminder: true, waterReminder: true, photoReminder: true };

      if (!p) {
        return {
          hasProfile: false,
          today: null,
          week: [null, null, null, null, null, null, null],
          meals: [],
          waterMl: 0,
          waterGoalMl: 0,
          todayStatus: null,
          weekStatus: [null, null, null, null, null, null, null],
          streak: 0,
          latestWeightKg: null,
          activity: null,
          reminders,
        };
      }

      const week = weeklyPlan(p.style as Style, p.place as Place, p.level as Level).map(
        (d) =>
          d
            ? {
                focus: d.focus,
                minutes: d.minutes ?? 45,
                exercises: d.exercises.map((e) => ({
                  name: e.name,
                  sets: e.sets,
                  cue: e.cue,
                  rest: e.rest ?? "60–90 sec",
                })),
              }
            : null,
      );
      const mondayIndex = (args.weekday + 6) % 7; // JS Sun=0 → Mon=0
      const today = week[mondayIndex] ?? null;

      const waterRows = await db
        .select()
        .from(schema.waterLogs)
        .where(eq(schema.waterLogs.date, args.date));
      const waterMl = waterRows.reduce((sum, r) => sum + r.ml, 0);

      // Local-date key helper: day arithmetic on the YYYY-MM-DD parts the
      // client sent, so week/streak math never crosses a UTC boundary.
      const keyOf = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const [yy = 1970, mm = 1, dd = 1] = args.date.split("-").map(Number);
      const monday = new Date(yy, mm - 1, dd);
      monday.setDate(monday.getDate() - mondayIndex);
      const weekKeys = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return keyOf(d);
      });

      // Latest workout status per date, for today + the whole week.
      const allWorkoutRows = await db
        .select()
        .from(schema.workoutLogs)
        .orderBy(desc(schema.workoutLogs.id));
      const latestByDate = new Map<string, "done" | "skipped">();
      for (const r of allWorkoutRows) {
        if (!latestByDate.has(r.date)) latestByDate.set(r.date, r.status);
      }
      const todayStatus = latestByDate.get(args.date) ?? null;
      const weekStatus = weekKeys.map((k) => latestByDate.get(k) ?? null);

      // Streak: consecutive calendar days with a "done" workout, ending
      // today or yesterday.
      const doneDates = new Set(
        allWorkoutRows.filter((r) => r.status === "done").map((r) => r.date),
      );
      let streak = 0;
      const cursor = new Date(yy, mm - 1, dd);
      if (!doneDates.has(args.date)) cursor.setDate(cursor.getDate() - 1);
      for (;;) {
        if (!doneDates.has(keyOf(cursor))) break;
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      }

      const weightRows = await db
        .select()
        .from(schema.weightLogs)
        .orderBy(desc(schema.weightLogs.id))
        .limit(1);

      const activityRows = await db
        .select()
        .from(schema.activityLogs)
        .where(eq(schema.activityLogs.date, args.date))
        .orderBy(desc(schema.activityLogs.id))
        .limit(1);
      const activityRow = activityRows[0];

      return {
        hasProfile: true,
        today,
        week,
        meals: mealPlan(p.goal as Goal),
        waterMl,
        waterGoalMl: waterGoalMl(p.weightKg),
        todayStatus,
        weekStatus,
        streak,
        latestWeightKg: weightRows[0]?.weightKg ?? null,
        activity: activityRow
          ? {
              steps: activityRow.steps,
              sleepMinutes: activityRow.sleepMinutes,
              restingHr: activityRow.restingHr,
            }
          : null,
        reminders,
      };
    },
  }),

  logWater: defineAction({
    description: "Adds millilitres of water to a day's total (negative removes).",
    request: z.object({ date: dateKey, deltaMl: z.number().int().min(-5000).max(5000) }),
    response: z.object({ waterMl: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.waterLogs).values({
        date: args.date,
        ml: args.deltaMl,
      });
      const rows = await db
        .select()
        .from(schema.waterLogs)
        .where(eq(schema.waterLogs.date, args.date));
      const total = Math.max(0, rows.reduce((sum, r) => sum + r.ml, 0));
      ctx.invalidateQueries();
      return { waterMl: total };
    },
  }),

  logWorkout: defineAction({
    description: "Marks today's planned workout as done or skipped.",
    request: z.object({
      date: dateKey,
      sessionName: z.string().min(1).max(120),
      status: z.enum(["done", "skipped"]),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.workoutLogs).values({
        date: args.date,
        sessionName: args.sessionName,
        status: args.status,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logWeight: defineAction({
    description: "Records a body-weight measurement for a date.",
    request: z.object({ date: dateKey, weightKg: z.number().min(25).max(400) }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.weightLogs).values({
        date: args.date,
        weightKg: args.weightKg,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logActivity: defineAction({
    description:
      "Saves today's activity numbers (steps, sleep, resting heart rate) the user read off their watch or phone. One row per date; saving again replaces it.",
    request: z.object({
      date: dateKey,
      steps: z.number().int().min(0).max(200000).nullable(),
      sleepMinutes: z.number().int().min(0).max(1440).nullable(),
      restingHr: z.number().int().min(30).max(250).nullable(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      if (args.steps == null && args.sleepMinutes == null && args.restingHr == null) {
        throw new Error("Enter at least one of steps, sleep, or resting heart rate.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.activityLogs)
        .where(eq(schema.activityLogs.date, args.date))
        .limit(1);
      const values = {
        steps: args.steps,
        sleepMinutes: args.sleepMinutes,
        restingHr: args.restingHr,
      };
      if (existing[0]) {
        await db
          .update(schema.activityLogs)
          .set(values)
          .where(eq(schema.activityLogs.id, existing[0].id));
      } else {
        await db.insert(schema.activityLogs).values({ date: args.date, ...values });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getProgress: defineAction({
    description: "Returns weight history and progress photos (newest first) for the Progress tab.",
    request: z.object({ limit: z.number().int().positive().max(100).default(60) }),
    response: z.object({
      weights: z.array(
        z.object({ date: z.string(), weightKg: z.number() }),
      ),
      photos: z.array(
        z.object({
          id: z.number(),
          date: z.string(),
          imageUrl: z.string(),
          weightKg: z.number().nullable(),
          note: z.string(),
          coachNote: z.string().nullable(),
        }),
      ),
      summary: z.object({
        workoutsDone: z.number(),
        weighIns: z.number(),
        photoDays: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const weightRows = await db
        .select()
        .from(schema.weightLogs)
        .orderBy(asc(schema.weightLogs.id))
        .limit(args.limit);
      const photoRows = await db
        .select()
        .from(schema.progressPhotos)
        .orderBy(desc(schema.progressPhotos.id))
        .limit(args.limit);
      const photos = await Promise.all(
        photoRows.map(async (r) => ({
          id: r.id,
          date: r.date,
          imageUrl: await ctx.blobs.getUrl(r.blobKey),
          weightKg: r.weightKg,
          note: r.note,
          coachNote: r.coachNote,
        })),
      );
      return {
        weights: weightRows.map((r) => ({ date: r.date, weightKg: r.weightKg })),
        photos,
        summary: {
          workoutsDone: (await db.select().from(schema.workoutLogs)).filter(
            (r) => r.status === "done",
          ).length,
          weighIns: weightRows.length,
          photoDays: new Set(photoRows.map((r) => r.date)).size,
        },
      };
    },
  }),

  addProgressPhoto: defineAction({
    description:
      "Saves a daily progress photo and returns the coach's short note on it, based on the photo and the user's logged stats.",
    request: z.object({
      date: dateKey,
      dataBase64: z.string().min(1),
      mimeType: z.string(),
      weightKg: z.number().min(25).max(400).nullable(),
      note: z.string().max(300).default(""),
    }),
    response: z.object({ id: z.number(), coachNote: z.string() }),
    async handler(ctx, args) {
      if (args.mimeType !== "image/jpeg" && args.mimeType !== "image/png") {
        throw new Error("Please use a JPEG or PNG photo.");
      }
      const p = await loadProfile(ctx);
      if (!p) throw new Error("Finish your profile setup first.");
      const db = ctx.db<typeof schema>();

      const key = `progress/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const bytes = Buffer.from(args.dataBase64, "base64");
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });

      let coachNote =
        "Photo saved to your journey. Keep showing up daily — consistency is what the camera rewards.";
      try {
        coachNote = await coachCompleteText(
          ctx,
          [
            `The athlete just uploaded today's progress photo. Their goal is ${GOAL_LABELS[p.goal as Goal]}, current logged weight ${args.weightKg ?? p.weightKg} kg, target ${p.targetWeightKg ?? "not set"} kg.`,
            "Look at the photo and write a 2–3 sentence coach note: one specific, kind observation about visible effort/posture/presentation (never guess body-fat numbers or medical claims from a photo), and one concrete tip for tomorrow (sleep, protein, water, or training). Encouraging buddy tone.",
          ].join("\n"),
          {
            system: coachSystem(p),
            image: {
              dataBase64: args.dataBase64,
              mimeType: args.mimeType as "image/jpeg" | "image/png",
              caption: "Today's progress photo",
            },
          },
        );
      } catch {
        // Keep the fallback note above; the photo itself is already saved.
      }

      const inserted = await db
        .insert(schema.progressPhotos)
        .values({
          date: args.date,
          blobKey: key,
          weightKg: args.weightKg,
          note: args.note,
          coachNote,
        })
        .returning({ id: schema.progressPhotos.id });
      const row = inserted[0];
      if (!row) throw new Error("addProgressPhoto: insert returned no rows");
      if (args.weightKg) {
        await db.insert(schema.weightLogs).values({
          date: args.date,
          weightKg: args.weightKg,
        });
      }
      ctx.invalidateQueries();
      return { id: row.id, coachNote };
    },
  }),

  getChat: defineAction({
    description: "Returns the coach chat history, oldest first.",
    request: z.object({ limit: z.number().int().positive().max(200).default(100) }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.number(),
          role: z.enum(["user", "coach"]),
          content: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.chatMessages)
        .orderBy(asc(schema.chatMessages.id))
        .limit(args.limit);
      return {
        messages: rows.map((r) => ({
          id: r.id,
          role: r.role,
          content: r.content,
        })),
      };
    },
  }),

  chatWithCoach: defineAction({
    description: "Sends a message to the coach. Common questions are answered instantly from the user's own numbers (source: 'quick'); everything else goes to the AI coach (source: 'ai'), with a rule-based fallback if the AI is unreachable.",
    request: z.object({ message: z.string().trim().min(1).max(2000) }),
    response: z.object({ reply: z.string(), source: z.enum(["quick", "ai"]) }),
    async handler(ctx, args) {
      const p = await loadProfile(ctx);
      if (!p) throw new Error("Finish your profile setup first.");
      const db = ctx.db<typeof schema>();

      await db.insert(schema.chatMessages).values({
        role: "user",
        content: args.message,
      });

      // Hybrid step 1: instant answer for common questions, built from the
      // user's real stored numbers. No model call needed.
      const quick = quickAnswer(args.message, p);
      if (quick) {
        await db.insert(schema.chatMessages).values({
          role: "coach",
          content: quick,
        });
        ctx.invalidateQueries();
        return { reply: quick, source: "quick" as const };
      }

      const history = await db
        .select()
        .from(schema.chatMessages)
        .orderBy(desc(schema.chatMessages.id))
        .limit(12);
      const transcript = history
        .reverse()
        .map((m) => `${m.role === "user" ? "Athlete" : "Coach"}: ${m.content}`)
        .join("\n");

      const week = weeklyPlan(p.style as Style, p.place as Place, p.level as Level);
      const planText = week
        .map((d, i) =>
          d
            ? `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}: ${d.focus} (${d.exercises.map((e) => `${e.name} ${e.sets}`).join(", ")})`
            : `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}: Rest`,
        )
        .join("\n");
      const mealsText = mealPlan(p.goal as Goal)
        .map((m) => `${m.slot} (${m.time}): ${m.items.join("; ")}`)
        .join("\n");

      // Recent logged numbers, so the coach answers from the user's real
      // tracking — never invented stats.
      const recentWeights = await db
        .select()
        .from(schema.weightLogs)
        .orderBy(desc(schema.weightLogs.id))
        .limit(2);
      const latestActivity = await db
        .select()
        .from(schema.activityLogs)
        .orderBy(desc(schema.activityLogs.id))
        .limit(1);
      const trackingLines: string[] = [];
      const wNow = recentWeights[0];
      const wPrev = recentWeights[1];
      if (wNow) {
        trackingLines.push(
          `Latest logged weight: ${wNow.weightKg} kg on ${wNow.date}${wPrev ? ` (previous: ${wPrev.weightKg} kg on ${wPrev.date})` : ""}.`,
        );
      }
      const act = latestActivity[0];
      if (act) {
        const parts = [
          act.steps != null ? `${act.steps} steps` : null,
          act.sleepMinutes != null
            ? `${Math.floor(act.sleepMinutes / 60)}h ${act.sleepMinutes % 60}m sleep`
            : null,
          act.restingHr != null ? `resting heart rate ${act.restingHr} bpm` : null,
        ].filter(Boolean);
        if (parts.length > 0)
          trackingLines.push(`Latest activity (${act.date}): ${parts.join(", ")}.`);
      }
      const trackingText =
        trackingLines.length > 0
          ? `\n\nAthlete's logged tracking:\n${trackingLines.join("\n")}`
          : "";

      // Hybrid step 2: the real AI coach for everything else. If the model
      // call fails, fall back to rule-based plan basics rather than an error.
      let reply: string;
      let source: "quick" | "ai" = "ai";
      try {
        reply = await coachCompleteText(
          ctx,
          `Weekly plan:\n${planText}\n\nMeal guide:\n${mealsText}${trackingText}\n\nConversation so far:\n${transcript}\n\nReply to the athlete's latest message as their coach.`,
          { system: coachSystem(p) },
        );
      } catch {
        reply = fallbackAnswer(p);
        source = "quick";
      }

      await db.insert(schema.chatMessages).values({
        role: "coach",
        content: reply,
      });
      ctx.invalidateQueries();
      return { reply, source };
    },
  }),

  getSiteStatus: defineAction({
    description:
      "Returns the owner's own data counts and reminder settings for the Website tab's admin & status view.",
    request: z.object({}),
    response: z.object({
      hasProfile: z.boolean(),
      counts: z.object({
        weightLogs: z.number(),
        waterDays: z.number(),
        workoutsDone: z.number(),
        workoutsSkipped: z.number(),
        activityDays: z.number(),
        chatMessages: z.number(),
        photos: z.number(),
      }),
      reminders: z.object({
        workoutReminder: z.boolean(),
        waterReminder: z.boolean(),
        photoReminder: z.boolean(),
      }),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const p = await loadProfile(ctx);
      const waterRows = await db.select().from(schema.waterLogs);
      const workoutRows = await db.select().from(schema.workoutLogs);
      const reminderRows = await db
        .select()
        .from(schema.reminderSettings)
        .where(eq(schema.reminderSettings.id, 1))
        .limit(1);
      const r = reminderRows[0];
      return {
        hasProfile: p != null,
        counts: {
          weightLogs: (await db.select().from(schema.weightLogs)).length,
          waterDays: new Set(waterRows.map((row) => row.date)).size,
          workoutsDone: workoutRows.filter((row) => row.status === "done").length,
          workoutsSkipped: workoutRows.filter((row) => row.status === "skipped")
            .length,
          activityDays: (await db.select().from(schema.activityLogs)).length,
          chatMessages: (await db.select().from(schema.chatMessages)).length,
          photos: (await db.select().from(schema.progressPhotos)).length,
        },
        reminders: r
          ? {
              workoutReminder: r.workoutReminder,
              waterReminder: r.waterReminder,
              photoReminder: r.photoReminder,
            }
          : { workoutReminder: true, waterReminder: true, photoReminder: true },
      };
    },
  }),

  saveReminders: defineAction({
    description: "Saves which daily reminders (workout, water, photo) are on.",
    request: z.object({
      workoutReminder: z.boolean(),
      waterReminder: z.boolean(),
      photoReminder: z.boolean(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.reminderSettings)
        .where(eq(schema.reminderSettings.id, 1))
        .limit(1);
      if (existing[0]) {
        await db
          .update(schema.reminderSettings)
          .set({ ...args, updatedAt: new Date() })
          .where(eq(schema.reminderSettings.id, 1));
      } else {
        await db
          .insert(schema.reminderSettings)
          .values({ id: 1, ...args, updatedAt: new Date() });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
