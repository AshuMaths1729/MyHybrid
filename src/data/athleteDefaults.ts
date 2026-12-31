import { AthleteProfile, BodyMetricLog, MealLog, WorkoutLog } from '../types';
import { daysAgoISO, todayISO } from '../utils/format';

export const DEFAULT_ATHLETE_PROFILE: AthleteProfile = {
  name: 'Ashutosh',
  startDate: todayISO(),
  currentBlock: 1,
  currentWeek: 1,
  completedWeeks: [],
  completedBlocks: [],
  currentStats: {
    deadliftKg: 160,
    squatKg: 140,
    benchKg: 80,
    legPressKg: 560,
    pullupsMax: 25,
    pushupsMax: 50,
    weightedPushups20Kg: 10,
    monkeyBar60KgMeters: 10,
    dipsMax: 20,
    weightedDips20Kg: 10,
    runPaceSecPerKm: 330, // 5:30/km midpoint of 5-6 min/km
    weightKg: 63.4,
    bodyFatPct: 17.6,
  },
  goals3Month: {
    deadliftKg: 200,
    squatKg: 160,
    benchKg: 100,
    runPaceSecPerKm: 270, // 4:30/km
    weightKg: 67.0,
    bodyFatPct: 12.5,
  },
  dailyMacroTargets: {
    calories: 2800,
    proteinG: 150,
    carbsG: 345,
    fatG: 75,
  },
  dietRules: [
    'Pure vegetarian (strictly NO eggs, meat, or fish)',
    'Dairy allowed (Greek yogurt/skyr, paneer, cottage cheese, whey, milk, feta)',
    'London student budget (Lidl / Aldi / Tesco staples)',
    'Primary style: high-protein wraps & salads',
    'Once a week: Paneer or Chole Curry meal',
  ],
  injuryNotes: [
    'Left ankle post-fracture: reduced dorsiflexion — daily ankle mobility + heel-elevated squats if needed',
    'Cervical kyphosis (controlled): avoid heavy vertical axial-loaded overhead pressing; prefer landmine press, neutral-grip incline DB press, face pulls, and chin tucks',
  ],
};

export const SEED_METRICS: BodyMetricLog[] = [
  {
    id: 'metric_seed_1',
    date: daysAgoISO(14),
    createdAt: Date.now() - 14 * 86400000,
    weightKg: 63.4,
    bodyFatPct: 17.6,
    runPaceSecPerKm: 340,
    ankleMobilityScore: 3,
    neckComfortScore: 4,
    notes: 'Baseline post-HYROX block',
  },
  {
    id: 'metric_seed_2',
    date: daysAgoISO(7),
    createdAt: Date.now() - 7 * 86400000,
    weightKg: 63.9,
    bodyFatPct: 17.1,
    runPaceSecPerKm: 325,
    ankleMobilityScore: 3,
    neckComfortScore: 4,
    notes: 'Ankle dorsiflexion loosening up with banded warmups',
  },
  {
    id: 'metric_seed_3',
    date: daysAgoISO(1),
    createdAt: Date.now() - 1 * 86400000,
    weightKg: 64.2,
    bodyFatPct: 16.8,
    runPaceSecPerKm: 315,
    ankleMobilityScore: 4,
    neckComfortScore: 5,
    notes: 'Felt strong on tempo park run',
  },
];

export const SEED_WORKOUTS: WorkoutLog[] = [
  {
    id: 'wk_seed_1',
    date: daysAgoISO(4),
    createdAt: Date.now() - 4 * 86400000,
    title: 'Lower Strength + Left Ankle Prehab',
    blockNumber: 1,
    ankleMobilityDone: true,
    neckStatus: 'good',
    source: 'manual',
    exercises: [
      {
        id: 'ex_seed_dl',
        name: 'Conventional Deadlift',
        category: 'strength',
        sets: [
          { id: 's1', weightKg: 135, reps: 5, rpe: 7, completed: true },
          { id: 's2', weightKg: 145, reps: 5, rpe: 7.5, completed: true },
          { id: 's3', weightKg: 155, reps: 3, rpe: 8, completed: true },
          { id: 's4', weightKg: 160, reps: 2, rpe: 8.5, completed: true },
        ],
      },
      {
        id: 'ex_seed_sq',
        name: 'Heel-Elevated Back Squat',
        category: 'strength',
        ankleFocus: true,
        sets: [
          { id: 's5', weightKg: 115, reps: 6, rpe: 7.5, completed: true },
          { id: 's6', weightKg: 120, reps: 6, rpe: 8, completed: true },
          { id: 's7', weightKg: 125, reps: 5, rpe: 8.5, completed: true },
        ],
      },
    ],
  },
  {
    id: 'wk_seed_2',
    date: daysAgoISO(2),
    createdAt: Date.now() - 2 * 86400000,
    title: 'Upper Strength (Neck-Safe) + Park Intervals',
    blockNumber: 1,
    ankleMobilityDone: true,
    neckStatus: 'good',
    source: 'manual',
    exercises: [
      {
        id: 'ex_seed_bp',
        name: 'Barbell Bench Press',
        category: 'strength',
        sets: [
          { id: 's8', weightKg: 70, reps: 6, rpe: 7.5, completed: true },
          { id: 's9', weightKg: 75, reps: 5, rpe: 8, completed: true },
          { id: 's10', weightKg: 80, reps: 3, rpe: 8.5, completed: true },
        ],
      },
      {
        id: 'ex_seed_pu',
        name: 'Weighted Pull-Ups',
        category: 'calisthenics',
        sets: [
          { id: 's11', weightKg: 15, reps: 8, rpe: 8, completed: true },
          { id: 's12', weightKg: 15, reps: 8, rpe: 8.5, completed: true },
          { id: 's13', weightKg: 20, reps: 6, rpe: 9, completed: true },
        ],
      },
    ],
    run: {
      id: 'run_seed_1',
      runType: 'intervals',
      distanceKm: 5,
      durationMin: 26.2,
      paceSecPerKm: 315,
      location: 'Local Park Loop',
      notes: '6 x 400m @ 4:40/km with 90s jog recovery',
    },
  },
];

export const SEED_MEALS: MealLog[] = [
  {
    id: 'meal_seed_1',
    date: todayISO(),
    createdAt: Date.now() - 4 * 3600000,
    name: 'Skyr + Whey + Oats Power Bowl',
    category: 'breakfast',
    calories: 640,
    proteinG: 52,
    carbsG: 78,
    fatG: 12,
    costGBP: 1.9,
    source: 'manual',
  },
  {
    id: 'meal_seed_2',
    date: todayISO(),
    createdAt: Date.now() - 1 * 3600000,
    name: 'High-Protein Soya Chunk & Halloumi Wrap',
    category: 'wrap',
    calories: 720,
    proteinG: 46,
    carbsG: 72,
    fatG: 24,
    costGBP: 2.4,
    source: 'manual',
  },
];
