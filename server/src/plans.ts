// Curated training and meal templates for Gym Buddy AI.
//
// These are reference content, not user data: the weekly plan and the daily
// meal guide are selected from the user's stored profile (style, goal,
// level, place). Nothing here is presented as the user's own records.

export type Goal = "fat_loss" | "muscle_gain" | "strength" | "fitness";
export type Style = "bodybuilding" | "calisthenics" | "olympics" | "general";
export type Level = "beginner" | "intermediate" | "advanced";
export type Place = "gym" | "home";

export interface PlanExercise {
  name: string;
  sets: string;
  cue: string;
  /** Rest between sets, filled in by enrichment in weeklyPlan. */
  rest?: string;
}

export interface PlanDay {
  focus: string;
  exercises: PlanExercise[];
  /** Estimated session length in minutes, filled in by weeklyPlan. */
  minutes?: number;
}

export interface MealSlot {
  slot: string;
  time: string;
  items: string[];
  note: string;
}

const ex = (name: string, sets: string, cue: string): PlanExercise => ({
  name,
  sets,
  cue,
});

// ---------------------------------------------------------------------------
// Weekly templates. Index 0 = Monday ... 6 = Sunday. `null` = rest day.
// ---------------------------------------------------------------------------

const BODYBUILDING_GYM: (PlanDay | null)[] = [
  {
    focus: "Chest + Triceps",
    exercises: [
      ex("Barbell Bench Press", "4 × 8–10", "Control the bar down, press up hard."),
      ex("Incline Dumbbell Press", "3 × 10–12", "Squeeze the upper chest at the top."),
      ex("Cable Fly", "3 × 12–15", "Slow stretch, soft elbows."),
      ex("Rope Pushdown", "3 × 12–15", "Elbows locked to your sides."),
      ex("Overhead Cable Extension", "2 × 12", "Full stretch behind the head."),
    ],
  },
  {
    focus: "Back + Biceps",
    exercises: [
      ex("Deadlift", "4 × 5–6", "Flat back, push the floor away."),
      ex("Lat Pulldown", "4 × 10–12", "Chest up, pull to the upper chest."),
      ex("Seated Cable Row", "3 × 10–12", "Squeeze shoulder blades together."),
      ex("Barbell Curl", "3 × 10–12", "No swinging — strict form."),
      ex("Hammer Curl", "2 × 12", "Thumbs up, full range."),
    ],
  },
  {
    focus: "Legs",
    exercises: [
      ex("Barbell Squat", "4 × 6–8", "Knees track over toes, chest tall."),
      ex("Romanian Deadlift", "3 × 10", "Hinge at the hips, soft knees."),
      ex("Leg Press", "3 × 12", "Full foot on the plate, no knee lockout."),
      ex("Walking Lunges", "2 × 12 each leg", "Long steps, torso upright."),
      ex("Standing Calf Raise", "4 × 15", "Pause one second at the top."),
    ],
  },
  null,
  {
    focus: "Shoulders + Arms",
    exercises: [
      ex("Overhead Press", "4 × 8", "Brace your core, press straight up."),
      ex("Lateral Raise", "4 × 12–15", "Lead with elbows, slight lean forward."),
      ex("Rear Delt Fly", "3 × 15", "Light weight, pure squeeze."),
      ex("Incline Dumbbell Curl", "3 × 10", "Let the arms hang behind the body."),
      ex("Skull Crushers", "3 × 10–12", "Lower to the forehead, elbows in."),
    ],
  },
  {
    focus: "Full Body Pump + Core",
    exercises: [
      ex("Goblet Squat", "3 × 12", "Elbows inside knees at the bottom."),
      ex("Push-Ups", "3 × max", "Stop one rep before form breaks."),
      ex("Dumbbell Row", "3 × 12 each side", "Pull to the hip, not the chest."),
      ex("Plank", "3 × 45 sec", "Ribs down, glutes tight."),
      ex("Dead Bug", "3 × 10 each side", "Lower back glued to the floor."),
    ],
  },
  null,
];

const BODYBUILDING_HOME: (PlanDay | null)[] = [
  {
    focus: "Push (Home)",
    exercises: [
      ex("Push-Ups", "4 × max", "Chest to a fist-height from the floor."),
      ex("Pike Push-Ups", "3 × 10", "Hips high — this hits the shoulders."),
      ex("Chair Dips", "3 × 12", "Shoulders away from your ears."),
      ex("Diamond Push-Ups", "2 × max", "Hands under the sternum for triceps."),
    ],
  },
  {
    focus: "Legs (Home)",
    exercises: [
      ex("Bodyweight Squat", "4 × 20", "Sit back, stand tall."),
      ex("Reverse Lunges", "3 × 12 each leg", "Soft landing, knee tracks straight."),
      ex("Glute Bridge", "3 × 15", "Squeeze two seconds at the top."),
      ex("Wall Sit", "3 × 45 sec", "Thighs parallel to the floor."),
      ex("Calf Raises", "4 × 20", "Slow up, slower down."),
    ],
  },
  null,
  {
    focus: "Pull + Core (Home)",
    exercises: [
      ex("Doorframe Rows", "4 × 12", "Use a sturdy door or table edge."),
      ex("Superman Pulls", "3 × 15", "Lift chest, pull elbows to ribs."),
      ex("Backpack Rows", "3 × 12", "Load a bag with books for weight."),
      ex("Plank", "3 × 45 sec", "Straight line head to heels."),
      ex("Leg Raises", "3 × 12", "No swinging, control the drop."),
    ],
  },
  {
    focus: "Full Body (Home)",
    exercises: [
      ex("Burpees", "3 × 10", "Explode up, land soft."),
      ex("Push-Ups", "3 × max", "Quality over quantity."),
      ex("Split Squats", "3 × 10 each leg", "Torso tall, long stance."),
      ex("Mountain Climbers", "3 × 30 sec", "Hips low, fast feet."),
      ex("Side Plank", "2 × 30 sec each side", "Stack the feet, lift the hips."),
    ],
  },
  null,
  null,
];

const CALISTHENICS: (PlanDay | null)[] = [
  {
    focus: "Push Strength",
    exercises: [
      ex("Push-Ups (progress to archer)", "5 × 8–12", "One clean progression step at a time."),
      ex("Dips (bars or chairs)", "4 × 8–12", "Full depth, lock out at the top."),
      ex("Pike Push-Ups", "4 × 8", "Build toward handstand push-ups."),
      ex("Pseudo-Planche Lean", "3 × 20 sec", "Straight arms, lean forward slowly."),
    ],
  },
  {
    focus: "Pull Strength",
    exercises: [
      ex("Pull-Ups / Australian Rows", "5 × max", "Dead hang start, chin over bar."),
      ex("Scapula Pulls", "3 × 10", "Hang and lift with straight arms."),
      ex("Towel Rows", "3 × 12", "Strong door anchor, slow pull."),
      ex("Dead Hang", "3 × 30–60 sec", "Grip strength is pull strength."),
    ],
  },
  {
    focus: "Legs + Explosive",
    exercises: [
      ex("Pistol Squat Progression", "4 × 6 each leg", "Use a chair or box as needed."),
      ex("Jump Squats", "3 × 12", "Land soft, explode again."),
      ex("Nordic Curl Negatives", "3 × 5", "Lower as slowly as you can."),
      ex("Single-Leg Calf Raise", "3 × 15 each", "Full stretch at the bottom."),
    ],
  },
  null,
  {
    focus: "Core + Skills",
    exercises: [
      ex("Hollow Body Hold", "4 × 30 sec", "Lower back pressed to the floor."),
      ex("L-Sit Progression", "4 × 10–15 sec", "Start tucked, extend one leg."),
      ex("Handstand Wall Practice", "5 × 20–30 sec", "Kick up gently, fingers spread."),
      ex("Dragon Flag Negatives", "3 × 5", "Lower the body as one stiff plank."),
    ],
  },
  {
    focus: "Full Body Circuit",
    exercises: [
      ex("Burpee Pull-Up / Burpee", "3 × 8", "Smooth, unbroken rhythm."),
      ex("Push-Ups", "3 × max", "Leave one rep in the tank."),
      ex("Bodyweight Rows", "3 × 12", "Chest to the bar."),
      ex("Walking Lunges", "3 × 20 steps", "Tall torso, long stride."),
    ],
  },
  null,
];

const OLYMPICS: (PlanDay | null)[] = [
  {
    focus: "Snatch Technique",
    exercises: [
      ex("Hang Power Snatch", "5 × 3", "Light bar — speed and positions first."),
      ex("Overhead Squat", "4 × 4", "Bar locked over the mid-foot."),
      ex("Snatch Pull", "4 × 4", "Aggressive hip contact, tall finish."),
      ex("Back Squat", "4 × 5", "Strong brace, full depth."),
    ],
  },
  {
    focus: "Clean & Jerk",
    exercises: [
      ex("Power Clean", "5 × 3", "Catch with elbows high."),
      ex("Push Jerk", "4 × 3", "Dip straight, drive under the bar."),
      ex("Front Squat", "4 × 4", "Upright torso, elbows up."),
      ex("Clean Pull", "3 × 4", "Stay over the bar longer than you want."),
    ],
  },
  null,
  {
    focus: "Strength Base",
    exercises: [
      ex("Back Squat", "5 × 4", "Heaviest quality sets of the week."),
      ex("Strict Press", "4 × 6", "No leg drive — pure pressing."),
      ex("Romanian Deadlift", "3 × 8", "Hamstrings loaded, back flat."),
      ex("Barbell Row", "3 × 10", "Pull to the lower ribs."),
    ],
  },
  {
    focus: "Speed + Power",
    exercises: [
      ex("Hang Clean", "5 × 3", "Fast elbows under the bar."),
      ex("Split Jerk Footwork Drills", "4 × 4", "No weight — own the split position."),
      ex("Box Jumps", "4 × 5", "Full hip extension, step down."),
      ex("Push Press", "3 × 5", "One sharp dip and drive."),
    ],
  },
  {
    focus: "Full Lifts (Light)",
    exercises: [
      ex("Snatch", "6 × 2 @ 70%", "Technique day — no misses allowed."),
      ex("Clean & Jerk", "6 × 1+1 @ 70%", "Reset fully between reps."),
      ex("Front Squat", "3 × 3", "Fast stand out of the hole."),
      ex("Core Circuit", "3 rounds", "Plank, side plank, dead bugs."),
    ],
  },
  null,
];

const GENERAL_GYM: (PlanDay | null)[] = [
  {
    focus: "Full Body A",
    exercises: [
      ex("Goblet Squat", "3 × 10", "Comfortable weight, perfect depth."),
      ex("Machine Chest Press", "3 × 10", "Smooth press, no bouncing."),
      ex("Lat Pulldown", "3 × 12", "Pull to the chest, tall posture."),
      ex("Plank", "3 × 30 sec", "Breathe steadily, stay tight."),
    ],
  },
  {
    focus: "Walk + Mobility",
    exercises: [
      ex("Brisk Walk / Cycling", "30 min", "Pace where you can still talk."),
      ex("Hip Opener Stretch", "2 × 60 sec each side", "Breathe into the stretch."),
      ex("Cat-Cow + Thoracic Rotations", "2 × 8", "Slow, pain-free range."),
    ],
  },
  {
    focus: "Full Body B",
    exercises: [
      ex("Dumbbell Romanian Deadlift", "3 × 10", "Hinge, don't squat it."),
      ex("Seated Row", "3 × 12", "Squeeze for one second."),
      ex("Incline Push-Ups / Press", "3 × 10", "Pick the version you own."),
      ex("Dead Bug", "3 × 8 each side", "Exhale fully on each rep."),
    ],
  },
  null,
  {
    focus: "Full Body C",
    exercises: [
      ex("Leg Press", "3 × 12", "Steady tempo, full foot contact."),
      ex("Dumbbell Shoulder Press", "3 × 10", "Ribs down as you press."),
      ex("Cable Row", "3 × 12", "Chest tall, elbows back."),
      ex("Glute Bridge", "3 × 12", "Two-second squeeze on top."),
    ],
  },
  {
    focus: "Cardio + Core",
    exercises: [
      ex("Steady Cardio (any machine)", "25–35 min", "Zone 2: conversational pace."),
      ex("Side Plank", "2 × 30 sec each side", "Hips stacked and high."),
      ex("Bird Dog", "3 × 8 each side", "Move slow, stay level."),
    ],
  },
  null,
];

const GENERAL_HOME: (PlanDay | null)[] = [
  {
    focus: "Full Body A (Home)",
    exercises: [
      ex("Bodyweight Squat", "3 × 15", "Sit to a chair height."),
      ex("Push-Ups / Wall Push-Ups", "3 × 10", "Pick your level, keep form."),
      ex("Glute Bridge", "3 × 15", "Squeeze at the top."),
      ex("Dead Bug", "3 × 8 each side", "Slow and controlled."),
    ],
  },
  {
    focus: "Walk + Mobility",
    exercises: [
      ex("Brisk Walk", "30 min", "Outside if you can."),
      ex("Standing Hip Circles", "2 × 10 each side", "Big, smooth circles."),
      ex("Shoulder + Chest Stretch", "2 × 45 sec", "Gentle, no forcing."),
    ],
  },
  {
    focus: "Full Body B (Home)",
    exercises: [
      ex("Reverse Lunges", "3 × 10 each leg", "Hold a wall for balance if needed."),
      ex("Chair Dips", "3 × 10", "Small range is fine to start."),
      ex("Superman Holds", "3 × 20 sec", "Lift chest and thighs slightly."),
      ex("Plank", "3 × 30 sec", "Straight line, steady breathing."),
    ],
  },
  null,
  {
    focus: "Full Body C (Home)",
    exercises: [
      ex("Split Squats", "3 × 8 each leg", "Short range first, build depth."),
      ex("Pike Push-Ups", "3 × 8", "Hips high, head to the floor."),
      ex("Single-Leg Glute Bridge", "3 × 10 each", "Hips level the whole time."),
      ex("Side Plank", "2 × 25 sec each side", "Lift and breathe."),
    ],
  },
  {
    focus: "Light Cardio + Stretch",
    exercises: [
      ex("March in Place / Walk", "20–30 min", "Easy, enjoyable pace."),
      ex("Full-Body Stretch Flow", "10 min", "Move joint to joint, breathe."),
    ],
  },
  null,
];

function baseWeek(style: Style, place: Place): (PlanDay | null)[] {
  switch (style) {
    case "bodybuilding":
      return place === "gym" ? BODYBUILDING_GYM : BODYBUILDING_HOME;
    case "calisthenics":
      return CALISTHENICS;
    case "olympics":
      return OLYMPICS;
    case "general":
      return place === "gym" ? GENERAL_GYM : GENERAL_HOME;
  }
}

/** Scale a template to the user's level without inventing a new program. */
function scaleDay(day: PlanDay, level: Level): PlanDay {
  if (level === "intermediate") return day;
  if (level === "beginner") {
    return {
      focus: day.focus,
      exercises: day.exercises.map((e) => ({
        ...e,
        sets: e.sets.replace(/^(\d+)/, (m) => String(Math.max(2, Number(m) - 1))),
        cue: `${e.cue} Start light — form first.`,
      })),
    };
  }
  return {
    focus: day.focus,
    exercises: day.exercises.map((e) => ({
      ...e,
      sets: e.sets.replace(/^(\d+)/, (m) => String(Number(m) + 1)),
    })),
  };
}

function isTimed(sets: string): boolean {
  return /sec|min|rounds/.test(sets);
}

function setCount(sets: string): number {
  const m = sets.match(/^(\d+)/);
  return m ? Number(m[1]) : 3;
}

/**
 * Add rest-between-sets guidance and an estimated session length to a day.
 * Rest follows standard coaching practice: longer after the day's first
 * (heaviest) lift, shorter for accessories, brief for timed holds/cardio.
 * The estimate is ~2.5 minutes per set including rest, rounded to 5.
 */
function enrichDay(day: PlanDay): PlanDay {
  const exercises = day.exercises.map((e, i) => ({
    ...e,
    rest:
      e.rest ??
      (isTimed(e.sets) ? "30–60 sec" : i === 0 ? "90–120 sec" : "60–90 sec"),
  }));
  const totalSets = exercises.reduce((sum, e) => sum + setCount(e.sets), 0);
  const minutes = Math.max(15, Math.round((totalSets * 2.5) / 5) * 5);
  return { ...day, exercises, minutes };
}

export function weeklyPlan(
  style: Style,
  place: Place,
  level: Level,
): (PlanDay | null)[] {
  return baseWeek(style, place).map((d) =>
    d ? enrichDay(scaleDay(d, level)) : null,
  );
}

// ---------------------------------------------------------------------------
// Meal templates (budget-friendly Indian staples, per the user's plan doc).
// ---------------------------------------------------------------------------

const MEALS: Record<Goal, MealSlot[]> = {
  fat_loss: [
    {
      slot: "Breakfast",
      time: "8:00 AM",
      items: ["2 boiled eggs or sprouts chaat", "1 bowl poha / upma", "Black coffee or green tea"],
      note: "Protein first — it keeps you full till lunch.",
    },
    {
      slot: "Lunch",
      time: "1:00 PM",
      items: ["2 roti", "1 big bowl dal or rajma", "Sabzi + salad", "1 small bowl curd"],
      note: "Fill half the plate with sabzi and salad.",
    },
    {
      slot: "Evening snack",
      time: "5:00 PM",
      items: ["Roasted chana or makhana", "Buttermilk / chaas"],
      note: "Skip the fried snacks — this is where fat loss is won.",
    },
    {
      slot: "Dinner",
      time: "8:00 PM",
      items: ["Grilled paneer / chicken / soya curry", "1 roti or small rice portion", "Big salad bowl"],
      note: "Lightest meal of the day. Finish 2 hours before sleep.",
    },
  ],
  muscle_gain: [
    {
      slot: "Breakfast",
      time: "8:00 AM",
      items: ["3 eggs (any style) or paneer bhurji", "2 slices toast / paratha", "1 banana + 1 glass milk"],
      note: "Big breakfast — you're building, so eat like it.",
    },
    {
      slot: "Lunch",
      time: "1:00 PM",
      items: ["3 roti or 1.5 cups rice", "Chicken / paneer / soya curry", "Dal + sabzi", "Curd bowl"],
      note: "Protein in every meal: dal, paneer, egg, soya, chicken — jo suit kare.",
    },
    {
      slot: "Pre-workout",
      time: "5:00 PM",
      items: ["Banana + peanut butter on toast", "Black coffee (optional)"],
      note: "Carbs before training = better lifts.",
    },
    {
      slot: "Dinner",
      time: "8:30 PM",
      items: ["Rice + chicken / paneer curry", "Dal", "1 glass milk before bed"],
      note: "Post-workout dinner is your growth meal. Don't skip it.",
    },
  ],
  strength: [
    {
      slot: "Breakfast",
      time: "8:00 AM",
      items: ["Egg omelette (3 eggs) or besan chilla", "Oats with milk and nuts", "Fruit"],
      note: "Heavy training needs a heavy start.",
    },
    {
      slot: "Lunch",
      time: "1:00 PM",
      items: ["Rice or roti (generous portion)", "Chicken / mutton / rajma curry", "Dal + sabzi + curd"],
      note: "Eat to recover — strength is built at the table too.",
    },
    {
      slot: "Pre-workout",
      time: "5:00 PM",
      items: ["Banana + dates", "Coffee or tea"],
      note: "Fast carbs 45 minutes before the session.",
    },
    {
      slot: "Dinner",
      time: "8:30 PM",
      items: ["Roti + paneer / egg curry", "Dal", "Milk with turmeric before bed"],
      note: "Protein + sleep is the whole recovery program.",
    },
  ],
  fitness: [
    {
      slot: "Breakfast",
      time: "8:00 AM",
      items: ["Idli / dosa / poha (rotate daily)", "1 boiled egg or sprouts", "Tea or coffee"],
      note: "Simple, balanced, repeatable.",
    },
    {
      slot: "Lunch",
      time: "1:00 PM",
      items: ["2 roti or 1 cup rice", "Dal", "Seasonal sabzi", "Salad + curd"],
      note: "The classic thali balance: carbs, protein, fibre.",
    },
    {
      slot: "Evening snack",
      time: "5:00 PM",
      items: ["Fruit bowl or roasted makhana", "Buttermilk"],
      note: "Bridge the gap so dinner stays sensible.",
    },
    {
      slot: "Dinner",
      time: "8:00 PM",
      items: ["Khichdi / dal-rice / roti-sabzi", "Paneer or egg on training days"],
      note: "Light and early on rest days.",
    },
  ],
};

export function mealPlan(goal: Goal): MealSlot[] {
  return MEALS[goal];
}

// ---------------------------------------------------------------------------
// Label maps shared by server prompts and client rendering.
// ---------------------------------------------------------------------------

export const GOAL_LABELS: Record<Goal, string> = {
  fat_loss: "Fat loss",
  muscle_gain: "Muscle gain",
  strength: "Strength",
  fitness: "General fitness",
};

export const STYLE_LABELS: Record<Style, string> = {
  bodybuilding: "Bodybuilding",
  calisthenics: "Calisthenics",
  olympics: "Olympic lifting",
  general: "General training",
};

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};
