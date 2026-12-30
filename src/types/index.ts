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

export interface AthleteProfile {
  name: string;
  startDate: string;
  currentBlock: number; // 1..6 (each block = 2 weeks)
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
