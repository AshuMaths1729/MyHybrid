export interface ExerciseSet {
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  completed: boolean;
  isPR?: boolean;
  setType?: 'warmup' | 'top' | 'backoff' | 'working';
  notes?: string;
}

export interface ExerciseLogEntry {
  id: string;
  name: string;
  category: 'strength' | 'calisthenics' | 'mobility' | 'accessory';
  sets: ExerciseSet[];
  restSec?: number;
  restLabel?: string;
  neckCaution?: boolean;
  ankleFocus?: boolean;
}

export interface RunEntry {
  id: string;
  runType: 'easy' | 'intervals' | 'tempo' | 'long' | 'brick';
  distanceKm: number;
  durationMin: number;
  paceSecPerKm: number; // e.g., 300 = 5:00/km
  location?: string;
  notes?: string;
}

export interface WorkoutLog {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  title: string;
  blockNumber: number;
  weekNumber?: number; // 1..12
  dayIndex?: number; // 0 = Mon .. 6 = Sun
  exercises: ExerciseLogEntry[];
  run?: RunEntry;
  ankleMobilityDone: boolean;
  neckStatus: 'good' | 'tight' | 'caution';
  notes?: string;
  source: 'manual' | 'voice' | 'chat';
}

export type MealCategory = 'wrap' | 'salad' | 'curry' | 'breakfast' | 'shake' | 'snack';

export interface MealLog {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  name: string;
  category: MealCategory;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  costGBP?: number;
  notes?: string;
  source: 'manual' | 'voice' | 'chat';
}

export interface BodyMetricLog {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  weightKg?: number;
  bodyFatPct?: number;
  runPaceSecPerKm?: number;
  ankleMobilityScore?: number; // 1-5
  neckComfortScore?: number; // 1-5
  notes?: string;
}

export interface ExerciseWeightAdjustment {
  blockNumber: number;
  dayName: string;
  exerciseName: string;
  oldWeek1Kg: number;
  newWeek1Kg: number;
  oldWeek2Kg: number;
  newWeek2Kg: number;
  reason: string;
}

export interface RunPlanAdjustment {
  blockNumber: number;
  dayName: string;
  newSummary: string;
  newTargetPace: string;
  newDistanceKm: number;
  reason: string;
}

export interface AiPlanReview {
  id: string;
  createdAt: number;
  targetBlockNumber: number;
  headline: string;
  progressSummary: string;
  projectedOutcome: string;
  recoveryNotes: string;
  exerciseAdjustments: ExerciseWeightAdjustment[];
  runAdjustments: RunPlanAdjustment[];
  applied: boolean;
}

export interface PlanOverrides {
  /** Key: `${blockNumber}:${dayName}:${exerciseName}` */
  exercises: Record<string, { week1WeightKg: number; week2WeightKg: number; reason?: string }>;
  /** Key: `${blockNumber}:${dayName}` */
  runs: Record<string, { summary: string; targetPace: string; distanceKm: number; reason?: string }>;
}

export interface PlannedExercise {
  name: string;
  sets: number;
  reps: string;
  week1WeightKg: number;
  week2WeightKg: number;
  weightUnitLabel?: string;
  setScheme?: 'straight' | 'top_backoff';
  targetLoadHint: string;
  category: 'strength' | 'calisthenics' | 'mobility' | 'accessory';
  neckCaution?: boolean;
  neckSafeSwap?: string;
  ankleFocus?: boolean;
  aiAdapted?: boolean;
  aiReason?: string;
}

export interface PlannedDay {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  title: string;
  focus: 'strength' | 'running' | 'hybrid' | 'recovery';
  runPrescription?: {
    runType: 'easy' | 'intervals' | 'tempo' | 'long' | 'brick';
    summary: string;
    targetPace: string;
    distanceKm: number;
  };
  exercises: PlannedExercise[];
}

export interface BiWeeklyBlock {
  blockNumber: number; // 1..N
  weekNumbers: [number, number]; // e.g., [1, 2]
  weeksLabel: string; // e.g., "Weeks 1–2"
  phaseName: string;
  coachingFocus: string;
  strengthProgression: string;
  runningProgression: string;
  big3Targets: {
    deadlift: [number, number];
    squat: [number, number];
    bench: [number, number];
  };
  days: PlannedDay[];
}

export interface PlannedMeal {
  id: string;
  slot: 'Pre-Workout' | 'Post-Workout' | 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner';
  name: string;
  category: MealCategory;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  costGBP: number;
  prep: string;
}

export interface PlannedDietDay {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  focusTag: string;
  meals: PlannedMeal[];
}

export interface ExerciseRpeMax {
  name: string;
  weightKg: number;
  reps: number;
  rpe: number; // 6..10
}

export type DietPreferenceType = 'pure_veg' | 'eggetarian' | 'vegan' | 'omnivore';

export interface OnboardingProfileInput {
  name: string;
  currentWeightKg: number;
  currentBodyFatPct: number;
  runPaceSecPerKm: number;
  rpeMaxes: ExerciseRpeMax[];
  trainingStyles: string[]; // e.g. ['Strength', 'Hybrid Running', 'Calisthenics']
  preferredExercises: string; // free text of exercises user does
  daysPerWeek: number; // 3..7
  injuries: string[]; // tags + custom notes
  injuryNotesText: string;
  dietPreference: DietPreferenceType;
  dairyAllowed: boolean;
  foodRoutineStyles: string[]; // e.g. ['Wraps & Salads', 'Indian Home-Cooked']
  foodRoutineNotes: string;
  mealsPerDay: number;
  weeklyBudgetGBP: number;
  goals: {
    deadliftKg: number;
    squatKg: number;
    benchKg: number;
    runPaceSecPerKm: number;
    weightKg: number;
    bodyFatPct: number;
    summary: string;
  };
}

export interface TimelineSuggestion {
  suggestedWeeks: number;
  rationale: string;
  dailyMacroTargets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  safetyNotes: string[];
  usedAi: boolean;
}

export interface AthleteProfile {
  name: string;
  startDate: string;
  currentBlock: number; // 1..N (each block = 2 weeks)
  currentWeek?: number; // 1..plannedWeeks
  completedWeeks?: number[]; // e.g. [1, 2, 3]
  completedBlocks?: number[]; // e.g. [1]
  onboardingCompleted?: boolean;
  onboardingInputs?: OnboardingProfileInput;
  plannedWeeks?: number;
  customTrainingPlan?: BiWeeklyBlock[];
  customDietPlan?: PlannedDietDay[];
  currentStats: {
    deadliftKg: number;
    squatKg: number;
    benchKg: number;
    legPressKg: number;
    pullupsMax: number;
    pushupsMax: number;
    weightedPushups20Kg: number;
    monkeyBar60KgMeters: number;
    dipsMax: number;
    weightedDips20Kg: number;
    runPaceSecPerKm: number;
    weightKg: number;
    bodyFatPct: number;
  };
  goals3Month: {
    deadliftKg: number;
    squatKg: number;
    benchKg: number;
    runPaceSecPerKm: number;
    weightKg: number;
    bodyFatPct: number;
  };
  dailyMacroTargets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  dietRules: string[];
  injuryNotes: string[];
  planOverrides?: PlanOverrides;
  latestAiReview?: AiPlanReview;
}

export interface ParsedLogPayload {
  workouts?: Array<{
    date?: string;
    title: string;
    exercises?: Array<{
      name: string;
      category?: 'strength' | 'calisthenics' | 'mobility' | 'accessory';
      sets: Array<{ weightKg: number; reps: number; rpe?: number }>;
    }>;
    run?: {
      runType: 'easy' | 'intervals' | 'tempo' | 'long' | 'brick';
      distanceKm: number;
      durationMin: number;
      paceSecPerKm?: number;
      location?: string;
    };
    ankleMobilityDone?: boolean;
    neckStatus?: 'good' | 'tight' | 'caution';
    notes?: string;
  }>;
  meals?: Array<{
    date?: string;
    name: string;
    category: MealCategory;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    costGBP?: number;
    notes?: string;
  }>;
  metrics?: {
    date?: string;
    weightKg?: number;
    bodyFatPct?: number;
    runPaceSecPerKm?: number;
    ankleMobilityScore?: number;
    neckComfortScore?: number;
    notes?: string;
  };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  viaVoice?: boolean;
  parsedLog?: ParsedLogPayload;
  logStatus?: 'pending' | 'saved' | 'discarded';
  savedIds?: {
    workoutIds?: string[];
    mealIds?: string[];
    metricId?: string;
  };
}

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export type AppTab = 'dashboard' | 'coach' | 'training' | 'diet' | 'progress';
