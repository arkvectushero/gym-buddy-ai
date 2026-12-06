// Drizzle schema for Gym Buddy AI.
//
// One profile row (id = 1) holds the user's body stats and training choices.
// Daily logs (water, weight, workouts) are keyed by the viewer's local
// calendar date as a YYYY-MM-DD string. Chat messages and progress photos
// accumulate over time.

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  gender: text("gender", { enum: ["male", "female", "other"] }).notNull(),
  age: integer("age").notNull(),
  heightCm: real("height_cm").notNull(),
  weightKg: real("weight_kg").notNull(),
  targetWeightKg: real("target_weight_kg"),
  bodyFatPct: real("body_fat_pct"),
  activityLevel: text("activity_level", {
    enum: ["sedentary", "light", "active", "athlete"],
  }).notNull(),
  goal: text("goal", {
    enum: ["fat_loss", "muscle_gain", "strength", "fitness"],
  }).notNull(),
  style: text("style", {
    enum: ["bodybuilding", "calisthenics", "olympics", "general"],
  }).notNull(),
  level: text("level", {
    enum: ["beginner", "intermediate", "advanced"],
  }).notNull(),
  place: text("place", { enum: ["gym", "home"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const weightLogs = sqliteTable("weight_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, viewer-local
  weightKg: real("weight_kg").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const waterLogs = sqliteTable("water_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, viewer-local
  ml: integer("ml").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const workoutLogs = sqliteTable("workout_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, viewer-local
  sessionName: text("session_name").notNull(),
  status: text("status", { enum: ["done", "skipped"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role", { enum: ["user", "coach"] }).notNull(),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const progressPhotos = sqliteTable("progress_photos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, viewer-local
  blobKey: text("blob_key").notNull(),
  weightKg: real("weight_kg"),
  note: text("note").notNull().default(""),
  coachNote: text("coach_note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const activityLogs = sqliteTable("activity_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD, viewer-local
  steps: integer("steps"),
  sleepMinutes: integer("sleep_minutes"),
  restingHr: integer("resting_hr"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const reminderSettings = sqliteTable("reminder_settings", {
  id: integer("id").primaryKey(),
  workoutReminder: integer("workout_reminder", { mode: "boolean" })
    .notNull()
    .default(true),
  waterReminder: integer("water_reminder", { mode: "boolean" })
    .notNull()
    .default(true),
  photoReminder: integer("photo_reminder", { mode: "boolean" })
    .notNull()
    .default(true),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
