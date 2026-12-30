import { PlanOverrides } from '../types';

export interface PlannedExercise {
  name: string;
  sets: number;
  reps: string;
  /** Exact progressive working weight in kg for the first week of this 2-week block */
  week1WeightKg: number;
  /** Exact progressive working weight in kg for the second week of this 2-week block */
  week2WeightKg: number;
  /** Optional display suffix like "DBs", "+kg", "per side", or "BW" */
  weightUnitLabel?: string;
  /** 'straight' = same weight across working sets; 'top_backoff' = 1 heavy top set + remaining sets at -8% */
  setScheme?: 'straight' | 'top_backoff';
  /** Coaching cue / RPE note */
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
  blockNumber: number; // 1..6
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

export interface RestRecommendation {
  restSec: number;
  restLabel: string;
}

export function getRecommendedRest(ex: {
  name: string;
  category: 'strength' | 'calisthenics' | 'mobility' | 'accessory';
  reps?: string;
  setScheme?: 'straight' | 'top_backoff';
}): RestRecommendation {
  const lower = ex.name.toLowerCase();
  const repNum = parseInt(ex.reps || '', 10) || 5;

  if (
    ex.category === 'mobility' ||
    lower.includes('face pull') ||
    lower.includes('chin tuck') ||
    lower.includes('calf') ||
    lower.includes('lateral raise')
  ) {
    return { restSec: 60, restLabel: '60s' };
  }

  if (
    lower.includes('curl') ||
    lower.includes('pushdown') ||
    lower.includes('triceps') ||
    lower.includes('skullcrusher')
  ) {
    return { restSec: 75, restLabel: '75s' };
  }

  const isPrimaryBarbell =
    (lower.includes('deadlift') && !lower.includes('romanian') && !lower.includes('rdl')) ||
    (lower.includes('squat') && !lower.includes('split')) ||
    (lower.includes('bench') && !lower.includes('db')) ||
    lower.includes('rack pull');

  if (isPrimaryBarbell) {
    if (repNum <= 3 || ex.setScheme === 'top_backoff') {
      return { restSec: 210, restLabel: '3–4 min' };
    }
    return { restSec: 180, restLabel: '3 min' };
  }

  if (
    ex.category === 'strength' ||
    lower.includes('db press') ||
    lower.includes('db bench') ||
    lower.includes('leg press') ||
    lower.includes('weighted pull') ||
    lower.includes('weighted dip') ||
    lower.includes('weighted push') ||
    lower.includes('split squat') ||
    lower.includes('landmine') ||
    lower.includes('romanian') ||
    lower.includes('rdl')
  ) {
    return { restSec: 120, restLabel: '2 min' };
  }

  if (
    lower.includes('row') ||
    lower.includes('pulldown') ||
    lower.includes('monkey bar') ||
    lower.includes('lunge')
  ) {
    return { restSec: 90, restLabel: '90s' };
  }

  return { restSec: 90, restLabel: '90s' };
}

export function roundToPlate(kg: number): number {
  if (kg <= 0) return 0;
  return Math.round(kg / 2.5) * 2.5;
}

export function formatExerciseWeight(
  ex: PlannedExercise,
  weekOffset: 0 | 1
): string {
  const kg = weekOffset === 0 ? ex.week1WeightKg : ex.week2WeightKg;
  if (kg <= 0) return ex.weightUnitLabel || 'BW';
  if (ex.weightUnitLabel === '+kg') return `+${kg} kg`;
  if (ex.weightUnitLabel) return `${kg} kg ${ex.weightUnitLabel}`;
  return `${kg} kg`;
}

export function formatExercisePrescription(
  ex: PlannedExercise,
  weekOffset: 0 | 1
): string {
  const targetKg = weekOffset === 0 ? ex.week1WeightKg : ex.week2WeightKg;
  if (ex.setScheme === 'top_backoff' && ex.sets >= 2 && targetKg > 0) {
    const backoffKg = roundToPlate(targetKg * 0.92);
    return `1×${ex.reps} @ ${targetKg}kg + ${ex.sets - 1}×${ex.reps} @ ${backoffKg}kg`;
  }
  return `${ex.sets}×${ex.reps} @ ${formatExerciseWeight(ex, weekOffset)}`;
}

export interface GeneratedSetSpec {
  weightKg: number;
  reps: number;
  rpe: number;
  setType: 'warmup' | 'top' | 'backoff' | 'working';
}

export function buildPlannedSets(
  ex: PlannedExercise,
  weekOffset: 0 | 1,
  includeWarmups: boolean
): GeneratedSetSpec[] {
  const targetKg = weekOffset === 0 ? ex.week1WeightKg : ex.week2WeightKg;
  const repNum = parseInt(ex.reps, 10) || 5;
  const sets: GeneratedSetSpec[] = [];

  if (includeWarmups && ex.category === 'strength' && targetKg >= 40) {
    sets.push(
      { weightKg: roundToPlate(targetKg * 0.6), reps: 5, rpe: 5, setType: 'warmup' },
      { weightKg: roundToPlate(targetKg * 0.8), reps: 3, rpe: 6, setType: 'warmup' }
    );
  }

  if (ex.setScheme === 'top_backoff' && ex.sets >= 2 && targetKg > 0) {
    const backoffKg = roundToPlate(targetKg * 0.92);
    sets.push({ weightKg: targetKg, reps: repNum, rpe: 8.5, setType: 'top' });
    for (let i = 1; i < ex.sets; i++) {
      sets.push({ weightKg: backoffKg, reps: repNum, rpe: 7.5, setType: 'backoff' });
    }
  } else {
    for (let i = 0; i < ex.sets; i++) {
      sets.push({ weightKg: targetKg, reps: repNum, rpe: 8, setType: 'working' });
    }
  }

  return sets;
}

export function applyPlanOverrides(
  blocks: BiWeeklyBlock[],
  overrides?: PlanOverrides
): BiWeeklyBlock[] {
  if (!overrides) return blocks;

  return blocks.map((block) => {
    let dlW1 = block.big3Targets.deadlift[0];
    let dlW2 = block.big3Targets.deadlift[1];
    let sqW1 = block.big3Targets.squat[0];
    let sqW2 = block.big3Targets.squat[1];
    let bpW1 = block.big3Targets.bench[0];
    let bpW2 = block.big3Targets.bench[1];

    const days = block.days.map((day) => {
      const runKey = `${block.blockNumber}:${day.dayName}`;
      const runOv = overrides.runs?.[runKey];
      const runPrescription =
        day.runPrescription && runOv
          ? {
              ...day.runPrescription,
              summary: runOv.summary,
              targetPace: runOv.targetPace,
              distanceKm: runOv.distanceKm,
            }
          : day.runPrescription;

      const exercises = day.exercises.map((ex) => {
        const key = `${block.blockNumber}:${day.dayName}:${ex.name}`;
        const ov = overrides.exercises?.[key];
        if (!ov) return ex;

        const lower = ex.name.toLowerCase();
        if (lower.includes('conventional deadlift')) {
          dlW1 = ov.week1WeightKg;
          dlW2 = ov.week2WeightKg;
        } else if (lower === 'back squat' || lower.startsWith('back squat (')) {
          sqW1 = ov.week1WeightKg;
          sqW2 = ov.week2WeightKg;
        } else if (lower === 'barbell bench press' || lower.startsWith('barbell bench press (')) {
          bpW1 = ov.week1WeightKg;
          bpW2 = ov.week2WeightKg;
        }

        return {
          ...ex,
          week1WeightKg: ov.week1WeightKg,
          week2WeightKg: ov.week2WeightKg,
          aiAdapted: true,
          aiReason: ov.reason,
        };
      });

      return { ...day, runPrescription, exercises };
    });

    return {
      ...block,
      big3Targets: {
        deadlift: [dlW1, dlW2],
        squat: [sqW1, sqW2],
        bench: [bpW1, bpW2],
      },
      days,
    };
  });
}

export const LEFT_ANKLE_MOBILITY_PROTOCOL = [
  {
    name: 'Banded Ankle Dorsiflexion Mobilization',
    prescription: '2 × 15 slow knee-over-toe rocks (left ankle priority)',
    why: 'Restores anterior talar glide post-fracture for deeper squat & cleaner running stride.',
  },
  {
    name: 'Tibialis Raises (Wall Lean)',
    prescription: '2 × 20 controlled reps',
    why: 'Strengthens shin decelerators to absorb running impact & protect ankle joint.',
  },
  {
    name: 'Eccentric Single-Leg Calf Lowering',
    prescription: '2 × 12 (3s down) on step',
    why: 'Rebuilds Achilles & soleus stiffness for faster 4:30/km ground contact.',
  },
  {
    name: 'Cervical Chin Tucks + Band Pull-Aparts',
    prescription: '2 × 15 before every upper session',
    why: 'Decompresses cervical kyphosis and activates deep neck flexors & lower traps.',
  },
];

export const BIWEEKLY_HYBRID_PLAN: BiWeeklyBlock[] = [
  {
    blockNumber: 1,
    weekNumbers: [1, 2],
    weeksLabel: 'Weeks 1–2',
    phaseName: 'Foundation & Rounded Volume (5 Gym + 2 Park Runs)',
    coachingFocus:
      '5 balanced gym days (Big-3, DB presses, back thickness/width, biceps & triceps) + 1 gym flush run + 2 park runs. Rebuilds strength post-HYROX while improving left ankle mobility.',
    strengthProgression: 'Straight Sets • 75–82% 1RM • Full upper/lower hypertrophy',
    runningProgression: '1 Gym Easy Run (Tue) + 2 Park Runs (Wed Intervals, Sat Tempo)',
    big3Targets: {
      deadlift: [142.5, 147.5],
      squat: [117.5, 122.5],
      bench: [70, 72.5],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Lower Strength A (Deadlift Focus)',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift',
            sets: 4,
            reps: '5',
            week1WeightKg: 142.5,
            week2WeightKg: 147.5,
            targetLoadHint: 'RPE 7.5–8, crisp lockouts',
            category: 'strength',
          },
          {
            name: 'Heel-Elevated Back Squat',
            sets: 3,
            reps: '6',
            week1WeightKg: 110,
            week2WeightKg: 115,
            targetLoadHint: 'Wedge under heels for left ankle',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Leg Press (Machine)',
            sets: 3,
            reps: '10',
            week1WeightKg: 440,
            week2WeightKg: 460,
            targetLoadHint: 'Full ROM, controlled eccentric',
            category: 'accessory',
          },
          {
            name: 'Seated Hamstring Curl',
            sets: 3,
            reps: '12',
            week1WeightKg: 55,
            week2WeightKg: 60,
            targetLoadHint: 'RPE 8, 2s lower',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Upper Push, Back & Arms + Gym Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '5 km easy gym treadmill / aerobic flush run',
          targetPace: '5:35–5:50 /km',
          distanceKm: 5,
        },
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: 4,
            reps: '6',
            week1WeightKg: 70,
            week2WeightKg: 72.5,
            targetLoadHint: 'RPE 7.5–8, controlled touch',
            category: 'strength',
          },
          {
            name: 'Weighted Pull-Ups',
            sets: 4,
            reps: '8',
            week1WeightKg: 15,
            week2WeightKg: 17.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Full dead-hang to chin',
            category: 'calisthenics',
          },
          {
            name: 'Flat DB Bench Press',
            sets: 3,
            reps: '10',
            week1WeightKg: 28,
            week2WeightKg: 30,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Full stretch at chest',
            category: 'accessory',
          },
          {
            name: 'Chest-Supported Row',
            sets: 3,
            reps: '10',
            week1WeightKg: 60,
            week2WeightKg: 65,
            targetLoadHint: 'Squeeze mid-back, zero neck strain',
            category: 'accessory',
          },
          {
            name: 'Incline DB Biceps Curl',
            sets: 3,
            reps: '12',
            week1WeightKg: 12,
            week2WeightKg: 14,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Strict elbows back',
            category: 'accessory',
          },
          {
            name: 'Cable Rope Triceps Pushdown',
            sets: 3,
            reps: '12',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            targetLoadHint: 'Full lockout & squeeze',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: Speed Intervals + Ankle/Core',
        focus: 'running',
        runPrescription: {
          runType: 'intervals',
          summary: '1.5 km warmup + 6 × 400m @ 4:45/km (90s jog) + 1 km cooldown',
          targetPace: '4:45 /km reps',
          distanceKm: 5,
        },
        exercises: [
          {
            name: 'Banded Ankle Dorsiflexion + Tib Raises',
            sets: 3,
            reps: '15',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Left ankle priority',
            category: 'mobility',
            ankleFocus: true,
          },
          {
            name: 'Hanging Leg Raises',
            sets: 3,
            reps: '12',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Controlled, no swing',
            category: 'calisthenics',
          },
        ],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Lower Strength B (Squat Focus)',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat (Wedge/Lifters)',
            sets: 4,
            reps: '5',
            week1WeightKg: 117.5,
            week2WeightKg: 122.5,
            targetLoadHint: 'RPE 7.5–8',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Romanian Deadlift (RDL)',
            sets: 3,
            reps: '8',
            week1WeightKg: 110,
            week2WeightKg: 115,
            targetLoadHint: '3s lower, hamstring stretch',
            category: 'strength',
          },
          {
            name: 'Bulgarian Split Squat',
            sets: 3,
            reps: '8/leg',
            week1WeightKg: 20,
            week2WeightKg: 22.5,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Left ankle stability focus',
            category: 'accessory',
            ankleFocus: true,
          },
          {
            name: 'Standing Calf Raise (Slow Eccentric)',
            sets: 3,
            reps: '12',
            week1WeightKg: 40,
            week2WeightKg: 45,
            targetLoadHint: '3s down, pause at bottom',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Upper DB Press, Back & Arms B',
        focus: 'strength',
        exercises: [
          {
            name: 'Incline Neutral-Grip DB Press',
            sets: 4,
            reps: '8',
            week1WeightKg: 28,
            week2WeightKg: 30,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Head flat on bench',
            category: 'strength',
            neckCaution: true,
            neckSafeSwap: 'Neutral grip protects cervical spine & shoulders',
          },
          {
            name: 'Seated Cable Row (Close Grip)',
            sets: 4,
            reps: '10',
            week1WeightKg: 60,
            week2WeightKg: 65,
            targetLoadHint: 'Pull to lower ribs',
            category: 'accessory',
          },
          {
            name: 'Half-Kneeling Landmine Press',
            sets: 3,
            reps: '10/side',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            targetLoadHint: 'Neck-safe shoulder press',
            category: 'accessory',
            neckCaution: true,
            neckSafeSwap: 'Replaces heavy standing OHP for cervical kyphosis safety',
          },
          {
            name: 'Weighted Dips',
            sets: 3,
            reps: '8',
            week1WeightKg: 15,
            week2WeightKg: 17.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Chest & triceps builder',
            category: 'calisthenics',
          },
          {
            name: 'EZ-Bar Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Strict, no lower back sway',
            category: 'accessory',
          },
          {
            name: 'Overhead Cable Triceps Extension',
            sets: 3,
            reps: '12',
            week1WeightKg: 22.5,
            week2WeightKg: 25,
            targetLoadHint: 'Neutral neck, deep long-head stretch',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Gym 5: Back, Arms & Calisthenics + Park Run 2',
        focus: 'hybrid',
        runPrescription: {
          runType: 'tempo',
          summary: 'Park Run 2: 1.5 km easy + 3 km tempo @ 5:05/km + 1.5 km cooldown',
          targetPace: '5:05 /km tempo',
          distanceKm: 6,
        },
        exercises: [
          {
            name: 'Wide-Grip Lat Pulldown',
            sets: 4,
            reps: '10',
            week1WeightKg: 65,
            week2WeightKg: 70,
            targetLoadHint: 'Full lat stretch, drive elbows down',
            category: 'accessory',
          },
          {
            name: 'Weighted Push-Ups',
            sets: 3,
            reps: '10',
            week1WeightKg: 15,
            week2WeightKg: 20,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Plate/vest, strict plank',
            category: 'calisthenics',
          },
          {
            name: 'DB Hammer Curls',
            sets: 3,
            reps: '12',
            week1WeightKg: 14,
            week2WeightKg: 16,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Brachialis & forearm thickness',
            category: 'accessory',
          },
          {
            name: 'Cable Face Pulls & Rear Delt Fly',
            sets: 3,
            reps: '15',
            week1WeightKg: 15,
            week2WeightKg: 17.5,
            targetLoadHint: 'Posture & neck health',
            category: 'mobility',
          },
          {
            name: 'Monkey Bar Loaded Traverse',
            sets: 3,
            reps: '10m',
            week1WeightKg: 40,
            week2WeightKg: 45,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Hybrid grip strength',
            category: 'calisthenics',
          },
        ],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Active Recovery, Mobility & Weekly Curry Prep',
        focus: 'recovery',
        exercises: [
          {
            name: 'Ankle Mobility + Thoracic Extension',
            sets: 2,
            reps: '10 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Daily flow',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
    ],
  },
  {
    blockNumber: 2,
    weekNumbers: [3, 4],
    weeksLabel: 'Weeks 3–4',
    phaseName: 'Volume Accumulation & Hypertrophy',
    coachingFocus:
      'Build working volume across Big-3, DB presses, rowing/lat work, and direct arm work while pushing park intervals to 800m repeats.',
    strengthProgression: 'Straight Sets • DL 155→162.5 • SQ 127.5→132.5 • BP 75→77.5 kg',
    runningProgression: '1 Gym Easy Run (6 km) + 2 Park Runs (5×800m + 8 km Progression)',
    big3Targets: {
      deadlift: [155, 162.5],
      squat: [127.5, 132.5],
      bench: [75, 77.5],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Deadlift 4×4 + Pause Squat',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift',
            sets: 4,
            reps: '4',
            week1WeightKg: 155,
            week2WeightKg: 162.5,
            targetLoadHint: 'RPE 8, explosive floor pull',
            category: 'strength',
          },
          {
            name: '2-Sec Pause Back Squat',
            sets: 3,
            reps: '5',
            week1WeightKg: 115,
            week2WeightKg: 120,
            targetLoadHint: '2s pause in the hole',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Leg Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 480,
            week2WeightKg: 510,
            targetLoadHint: 'Controlled tempo',
            category: 'accessory',
          },
          {
            name: 'Seated Hamstring Curl',
            sets: 3,
            reps: '12',
            week1WeightKg: 60,
            week2WeightKg: 65,
            targetLoadHint: 'Full contraction',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Bench 5×5, Back & Arms + Gym Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '6 km Zone 2 gym treadmill / easy run',
          targetPace: '5:25 /km',
          distanceKm: 6,
        },
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: 5,
            reps: '5',
            week1WeightKg: 75,
            week2WeightKg: 77.5,
            targetLoadHint: 'RPE 8, tight arch',
            category: 'strength',
          },
          {
            name: 'Weighted Pull-Ups',
            sets: 4,
            reps: '6',
            week1WeightKg: 20,
            week2WeightKg: 22.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Strict reps',
            category: 'calisthenics',
          },
          {
            name: 'Flat DB Bench Press',
            sets: 3,
            reps: '10',
            week1WeightKg: 30,
            week2WeightKg: 32,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'RPE 8',
            category: 'accessory',
          },
          {
            name: 'Single-Arm DB Row',
            sets: 3,
            reps: '10/side',
            week1WeightKg: 32,
            week2WeightKg: 34,
            weightUnitLabel: 'DB',
            targetLoadHint: 'Pull hip-pocket, brace core',
            category: 'accessory',
          },
          {
            name: 'Incline DB Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 14,
            week2WeightKg: 16,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Full stretch',
            category: 'accessory',
          },
          {
            name: 'Cable Rope Triceps Pushdown',
            sets: 3,
            reps: '12',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            targetLoadHint: 'Strict elbows',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: 800m VO2max Intervals',
        focus: 'running',
        runPrescription: {
          runType: 'intervals',
          summary: '5 × 800m @ 4:40/km (2 min jog)',
          targetPace: '4:40 /km',
          distanceKm: 6.5,
        },
        exercises: [
          {
            name: 'Left Ankle Dorsiflexion + Soleus Isometrics',
            sets: 3,
            reps: '30s',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Strict hold',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Squat 4×5 + Deficit Deadlift',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat',
            sets: 4,
            reps: '5',
            week1WeightKg: 127.5,
            week2WeightKg: 132.5,
            targetLoadHint: 'RPE 8',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Deficit Deadlift (2cm)',
            sets: 3,
            reps: '5',
            week1WeightKg: 137.5,
            week2WeightKg: 145,
            targetLoadHint: 'Build off-the-floor speed',
            category: 'strength',
          },
          {
            name: 'Walking Lunges',
            sets: 3,
            reps: '10/leg',
            week1WeightKg: 20,
            week2WeightKg: 22.5,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Steady knee tracking',
            category: 'accessory',
            ankleFocus: true,
          },
          {
            name: 'Standing Calf Raise',
            sets: 3,
            reps: '12',
            week1WeightKg: 45,
            week2WeightKg: 50,
            targetLoadHint: 'Slow eccentric',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Close-Grip Bench, Back & Arms',
        focus: 'strength',
        exercises: [
          {
            name: 'Close-Grip Bench Press',
            sets: 4,
            reps: '6',
            week1WeightKg: 70,
            week2WeightKg: 75,
            targetLoadHint: 'Triceps & lockout strength',
            category: 'strength',
          },
          {
            name: 'Chest-Supported T-Bar Row',
            sets: 4,
            reps: '10',
            week1WeightKg: 50,
            week2WeightKg: 55,
            targetLoadHint: 'Thick upper back',
            category: 'accessory',
          },
          {
            name: 'Single-Arm Landmine Press',
            sets: 3,
            reps: '8/side',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Neck-neutral pressing',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'Weighted Dips',
            sets: 4,
            reps: '8',
            week1WeightKg: 20,
            week2WeightKg: 22.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'RPE 8',
            category: 'calisthenics',
          },
          {
            name: 'EZ-Bar Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 32.5,
            week2WeightKg: 35,
            targetLoadHint: 'Controlled tempo',
            category: 'accessory',
          },
          {
            name: 'Overhead Cable Triceps Extension',
            sets: 3,
            reps: '12',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            targetLoadHint: 'Neutral neck',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Gym 5: Upper Back, DB Press & Arms + Park Run 2',
        focus: 'hybrid',
        runPrescription: {
          runType: 'long',
          summary: 'Park Run 2: 8 km progression (start 5:30/km, finish last 2 km @ 4:55/km)',
          targetPace: '5:15 avg',
          distanceKm: 8,
        },
        exercises: [
          {
            name: 'Neutral-Grip Lat Pulldown',
            sets: 4,
            reps: '10',
            week1WeightKg: 70,
            week2WeightKg: 75,
            targetLoadHint: 'Full lat stretch',
            category: 'accessory',
          },
          {
            name: 'Incline Neutral-Grip DB Press',
            sets: 3,
            reps: '10',
            week1WeightKg: 30,
            week2WeightKg: 32,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Neck flat on pad',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'Preacher / Cable Biceps Curl',
            sets: 3,
            reps: '12',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            targetLoadHint: 'Strict peak contraction',
            category: 'accessory',
          },
          {
            name: 'EZ-Bar Skullcrushers (Decline/Flat)',
            sets: 3,
            reps: '10',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            targetLoadHint: 'Control behind head',
            category: 'accessory',
          },
          {
            name: 'Cable Face Pulls',
            sets: 3,
            reps: '15',
            week1WeightKg: 17.5,
            week2WeightKg: 20,
            targetLoadHint: 'Cervical posture support',
            category: 'mobility',
          },
        ],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Mobility & Recovery',
        focus: 'recovery',
        exercises: [
          {
            name: 'Full Ankle & Cervical Mobility Circuit',
            sets: 1,
            reps: '15 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Easy flow',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
    ],
  },
  {
    blockNumber: 3,
    weekNumbers: [5, 6],
    weeksLabel: 'Weeks 5–6',
    phaseName: 'Strength-Speed & Lactate Threshold',
    coachingFocus:
      'Shift Big-3 to Top Set + Back-Offs (-8%) while keeping full back, DB press, and biceps/triceps hypertrophy across 5 gym days + 2 park runs.',
    strengthProgression: 'Top+BO • DL 170→175 • SQ 137.5→142.5 • BP 82.5→85 kg',
    runningProgression: '1 Gym Easy Run (6 km) + 2 Park Runs (4×1km @ 4:35 + 8 km Tempo)',
    big3Targets: {
      deadlift: [170, 175],
      squat: [137.5, 142.5],
      bench: [82.5, 85],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Heavy Deadlift Triples + Speed Squat',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift',
            sets: 4,
            reps: '3',
            week1WeightKg: 170,
            week2WeightKg: 175,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Set + 3 Back-Offs (-8%)',
            category: 'strength',
          },
          {
            name: 'Back Squat (Speed/Tech)',
            sets: 3,
            reps: '4',
            week1WeightKg: 122.5,
            week2WeightKg: 127.5,
            targetLoadHint: 'Fast concentric drive',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Romanian Deadlift (RDL)',
            sets: 3,
            reps: '8',
            week1WeightKg: 120,
            week2WeightKg: 125,
            targetLoadHint: 'RPE 8',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Bench 4×4, Back & Arms + Gym Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '6 km easy gym treadmill flush run',
          targetPace: '5:20 /km',
          distanceKm: 6,
        },
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: 4,
            reps: '4',
            week1WeightKg: 82.5,
            week2WeightKg: 85,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Set + 3 Back-Offs (-8%)',
            category: 'strength',
          },
          {
            name: 'Weighted Pull-Ups',
            sets: 4,
            reps: '6',
            week1WeightKg: 22.5,
            week2WeightKg: 25,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Controlled eccentric',
            category: 'calisthenics',
          },
          {
            name: 'Flat DB Bench Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 32,
            week2WeightKg: 34,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Chest hypertrophy',
            category: 'accessory',
          },
          {
            name: 'Chest-Supported Row',
            sets: 3,
            reps: '10',
            week1WeightKg: 67.5,
            week2WeightKg: 72.5,
            targetLoadHint: 'Mid-back thickness',
            category: 'accessory',
          },
          {
            name: 'Incline DB Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 16,
            week2WeightKg: 16,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Strict form',
            category: 'accessory',
          },
          {
            name: 'Cable Rope Triceps Pushdown',
            sets: 3,
            reps: '12',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Full lockout',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: 1 km Repeats (4:35/km Target)',
        focus: 'running',
        runPrescription: {
          runType: 'intervals',
          summary: '4 × 1 km @ 4:35/km (2 min jog)',
          targetPace: '4:35 /km',
          distanceKm: 7,
        },
        exercises: [
          {
            name: 'Ankle Pogo Hops (Low Impact)',
            sets: 3,
            reps: '20',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Elastic stiffness',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Heavy Squat 4×4 + Rack Pulls',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat',
            sets: 4,
            reps: '4',
            week1WeightKg: 137.5,
            week2WeightKg: 142.5,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Set + 3 Back-Offs (-8%)',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Mid-Shin Rack Pull',
            sets: 3,
            reps: '4',
            week1WeightKg: 175,
            week2WeightKg: 185,
            targetLoadHint: 'Overload lockout',
            category: 'strength',
          },
          {
            name: 'Leg Press',
            sets: 3,
            reps: '6',
            week1WeightKg: 520,
            week2WeightKg: 550,
            targetLoadHint: 'Heavy quad drive',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Pause Bench, Back & Arms',
        focus: 'strength',
        exercises: [
          {
            name: '1-Sec Pause Bench Press',
            sets: 4,
            reps: '5',
            week1WeightKg: 75,
            week2WeightKg: 77.5,
            targetLoadHint: 'Dead stop on chest',
            category: 'strength',
          },
          {
            name: 'Seated Cable Row',
            sets: 4,
            reps: '10',
            week1WeightKg: 70,
            week2WeightKg: 75,
            targetLoadHint: 'RPE 8.5',
            category: 'accessory',
          },
          {
            name: 'Weighted Dips',
            sets: 4,
            reps: '6',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'RPE 8.5',
            category: 'calisthenics',
          },
          {
            name: 'Machine Lateral Raise + Face Pull',
            sets: 3,
            reps: '15',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            targetLoadHint: 'Zero neck tension',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'EZ-Bar Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 35,
            week2WeightKg: 37.5,
            targetLoadHint: 'Strict curl',
            category: 'accessory',
          },
          {
            name: 'Overhead Cable Triceps Extension',
            sets: 3,
            reps: '12',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            targetLoadHint: 'Neutral neck',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Gym 5: Lats, DB Press & Arms + Park Run 2 Tempo',
        focus: 'hybrid',
        runPrescription: {
          runType: 'tempo',
          summary: 'Park Run 2: 2 km warmup + 4 km @ 4:50/km + 2 km cooldown',
          targetPace: '4:50 /km',
          distanceKm: 8,
        },
        exercises: [
          {
            name: 'Wide-Grip Lat Pulldown',
            sets: 4,
            reps: '8',
            week1WeightKg: 75,
            week2WeightKg: 80,
            targetLoadHint: 'Controlled pull',
            category: 'accessory',
          },
          {
            name: 'Incline Neutral-Grip DB Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 32,
            week2WeightKg: 34,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Neck flat on pad',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'DB Hammer Curls',
            sets: 3,
            reps: '10',
            week1WeightKg: 16,
            week2WeightKg: 18,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Strict reps',
            category: 'accessory',
          },
          {
            name: 'EZ-Bar Skullcrushers',
            sets: 3,
            reps: '10',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Controlled elbows',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Full Rest & Recovery',
        focus: 'recovery',
        exercises: [
          {
            name: 'Ankle & Neck Mobility',
            sets: 1,
            reps: '15 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Relaxed',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
    ],
  },
  {
    blockNumber: 4,
    weekNumbers: [7, 8],
    weeksLabel: 'Weeks 7–8',
    phaseName: 'Heavy Intensification & Race Pace Lock-In',
    coachingFocus:
      'Surpass prior PRs (Deadlift 185+, Bench 90+, Squat 147.5+) with Top Set + Back-Offs, backed by 5 gym days of DB presses, rows, and arm strength + 2 fast park runs.',
    strengthProgression: 'Top+BO • DL 182.5→187.5 • SQ 145→150 • BP 87.5→92.5 kg',
    runningProgression: '1 Gym Easy Run (6 km) + 2 Park Runs (5×1km @ 4:28 + 5 km Tempo)',
    big3Targets: {
      deadlift: [182.5, 187.5],
      squat: [145, 150],
      bench: [87.5, 92.5],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Deadlift Heavy Doubles + Back-Offs',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift',
            sets: 3,
            reps: '2',
            week1WeightKg: 182.5,
            week2WeightKg: 187.5,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Heavy Top Double + 2 Back-Offs (-8%)',
            category: 'strength',
          },
          {
            name: 'Deadlift Back-Offs',
            sets: 2,
            reps: '4',
            week1WeightKg: 162.5,
            week2WeightKg: 167.5,
            targetLoadHint: 'Clean bar speed',
            category: 'strength',
          },
          {
            name: 'Heel-Elevated Squat',
            sets: 3,
            reps: '5',
            week1WeightKg: 125,
            week2WeightKg: 130,
            targetLoadHint: 'RPE 7.5',
            category: 'strength',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Bench Heavy Triples, Back & Arms + Gym Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '6 km easy gym treadmill / flush run',
          targetPace: '5:15 /km',
          distanceKm: 6,
        },
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: 4,
            reps: '3',
            week1WeightKg: 87.5,
            week2WeightKg: 92.5,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Heavy Top Triple + 3 Back-Offs (-8%)',
            category: 'strength',
          },
          {
            name: 'Weighted Pull-Ups',
            sets: 4,
            reps: '5',
            week1WeightKg: 25,
            week2WeightKg: 27.5,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Heavy vertical pull',
            category: 'calisthenics',
          },
          {
            name: 'Incline Neutral-Grip DB Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 32,
            week2WeightKg: 34,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Neck flat on pad',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'Single-Arm DB Row',
            sets: 3,
            reps: '8/side',
            week1WeightKg: 36,
            week2WeightKg: 38,
            weightUnitLabel: 'DB',
            targetLoadHint: 'Heavy back thickness',
            category: 'accessory',
          },
          {
            name: 'EZ-Bar Biceps Curl',
            sets: 3,
            reps: '8',
            week1WeightKg: 37.5,
            week2WeightKg: 40,
            targetLoadHint: 'Strict reps',
            category: 'accessory',
          },
          {
            name: 'Cable Rope Triceps Pushdown',
            sets: 3,
            reps: '10',
            week1WeightKg: 32.5,
            week2WeightKg: 35,
            targetLoadHint: 'Lockout strength',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: 1 km Race-Pace Repeats',
        focus: 'running',
        runPrescription: {
          runType: 'intervals',
          summary: '5 × 1 km @ 4:28/km (2 min jog)',
          targetPace: '4:28 /km',
          distanceKm: 8,
        },
        exercises: [],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Squat Heavy Triples + Leg Press',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat',
            sets: 4,
            reps: '3',
            week1WeightKg: 145,
            week2WeightKg: 150,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Heavy Top Triple + 3 Back-Offs (-8%)',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Romanian Deadlift',
            sets: 3,
            reps: '6',
            week1WeightKg: 130,
            week2WeightKg: 135,
            targetLoadHint: 'RPE 8',
            category: 'strength',
          },
          {
            name: 'Leg Press',
            sets: 3,
            reps: '6',
            week1WeightKg: 560,
            week2WeightKg: 580,
            targetLoadHint: 'New Leg Press PR',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Upper Power, Back & Arms',
        focus: 'strength',
        exercises: [
          {
            name: 'Pin Bench Press (Mid-Range)',
            sets: 4,
            reps: '3',
            week1WeightKg: 90,
            week2WeightKg: 95,
            targetLoadHint: 'Overload sticking point',
            category: 'strength',
          },
          {
            name: 'Seated Cable Row',
            sets: 4,
            reps: '8',
            week1WeightKg: 75,
            week2WeightKg: 80,
            targetLoadHint: 'Heavy back pull',
            category: 'accessory',
          },
          {
            name: 'Weighted Dips',
            sets: 3,
            reps: '6',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            weightUnitLabel: '+kg',
            targetLoadHint: 'RPE 8.5',
            category: 'calisthenics',
          },
          {
            name: 'DB Hammer Curls',
            sets: 3,
            reps: '10',
            week1WeightKg: 18,
            week2WeightKg: 20,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Strict arms',
            category: 'accessory',
          },
          {
            name: 'Overhead Cable Triceps Extension',
            sets: 3,
            reps: '10',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Neutral neck',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Gym 5: Lats, DB Press & Grip + Park Run 2 Tempo',
        focus: 'hybrid',
        runPrescription: {
          runType: 'tempo',
          summary: 'Park Run 2: 1.5 km warmup + 5 km @ 4:40/km + 1.5 km cooldown',
          targetPace: '4:40 /km',
          distanceKm: 8,
        },
        exercises: [
          {
            name: 'Neutral-Grip Lat Pulldown',
            sets: 3,
            reps: '10',
            week1WeightKg: 77.5,
            week2WeightKg: 82.5,
            targetLoadHint: 'Upper back volume',
            category: 'accessory',
          },
          {
            name: 'Flat DB Bench Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 34,
            week2WeightKg: 36,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Crisp reps',
            category: 'accessory',
          },
          {
            name: 'Preacher / Cable Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            targetLoadHint: 'Pump & tendon health',
            category: 'accessory',
          },
          {
            name: 'Monkey Bar Loaded Traverse',
            sets: 3,
            reps: '10m',
            week1WeightKg: 55,
            week2WeightKg: 60,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Peak grip test',
            category: 'calisthenics',
          },
        ],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Rest & Mobility',
        focus: 'recovery',
        exercises: [
          {
            name: 'Ankle & Neck Mobility',
            sets: 1,
            reps: '15 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Easy',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
    ],
  },
  {
    blockNumber: 5,
    weekNumbers: [9, 10],
    weeksLabel: 'Weeks 9–10',
    phaseName: 'Hybrid Peak & Overreaching',
    coachingFocus:
      'Top singles/doubles at 92–95% 1RM + crisp back, DB press, and arm maintenance across 5 gym days while holding 4:30/km pace on 2 park runs.',
    strengthProgression: 'Top+BO • DL 192.5→195 • SQ 152.5→155 • BP 95→97.5 kg',
    runningProgression: '1 Gym Shakeout (5 km) + 2 Park Runs (3×2km @ 4:30 + 4 km Dress Rehearsal)',
    big3Targets: {
      deadlift: [192.5, 195],
      squat: [152.5, 155],
      bench: [95, 97.5],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Deadlift Top Singles + Speed Pulls',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift',
            sets: 3,
            reps: '1',
            week1WeightKg: 192.5,
            week2WeightKg: 195,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Single + 2 Back-Off Singles (-8%)',
            category: 'strength',
          },
          {
            name: 'Speed Deadlift',
            sets: 3,
            reps: '3',
            week1WeightKg: 160,
            week2WeightKg: 165,
            targetLoadHint: 'Max bar velocity',
            category: 'strength',
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Bench Heavy Doubles, Back & Arms + Gym Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '5 km easy gym treadmill shakeout',
          targetPace: '5:10 /km',
          distanceKm: 5,
        },
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: 3,
            reps: '2',
            week1WeightKg: 95,
            week2WeightKg: 97.5,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Double + 2 Back-Off Doubles (-8%)',
            category: 'strength',
          },
          {
            name: 'Weighted Pull-Ups',
            sets: 3,
            reps: '5',
            week1WeightKg: 27.5,
            week2WeightKg: 30,
            weightUnitLabel: '+kg',
            targetLoadHint: 'Maintain back tension',
            category: 'calisthenics',
          },
          {
            name: 'Incline Neutral-Grip DB Press',
            sets: 3,
            reps: '8',
            week1WeightKg: 34,
            week2WeightKg: 36,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Controlled volume',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'Incline DB Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 16,
            week2WeightKg: 18,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Low CNS fatigue',
            category: 'accessory',
          },
          {
            name: 'Cable Rope Triceps Pushdown',
            sets: 3,
            reps: '10',
            week1WeightKg: 35,
            week2WeightKg: 37.5,
            targetLoadHint: 'Lockout prep',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: 3 × 2 km @ Goal 4:30/km Pace',
        focus: 'running',
        runPrescription: {
          runType: 'intervals',
          summary: '3 × 2 km @ 4:30/km (2:30 jog)',
          targetPace: '4:30 /km',
          distanceKm: 8,
        },
        exercises: [],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Squat Top Doubles',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat',
            sets: 3,
            reps: '2',
            week1WeightKg: 152.5,
            week2WeightKg: 155,
            setScheme: 'top_backoff',
            targetLoadHint: '1 Top Double + 2 Back-Off Doubles (-8%)',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Leg Press',
            sets: 2,
            reps: '6',
            week1WeightKg: 560,
            week2WeightKg: 570,
            targetLoadHint: 'Low fatigue accessory',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Upper Speed, Rows & Arms',
        focus: 'strength',
        exercises: [
          {
            name: 'Paused Bench Press',
            sets: 4,
            reps: '3',
            week1WeightKg: 82.5,
            week2WeightKg: 85,
            targetLoadHint: 'Explosive off chest',
            category: 'strength',
          },
          {
            name: 'Chest-Supported Row',
            sets: 3,
            reps: '10',
            week1WeightKg: 72.5,
            week2WeightKg: 75,
            targetLoadHint: 'Upper back stability',
            category: 'accessory',
          },
          {
            name: 'EZ-Bar Biceps Curl',
            sets: 3,
            reps: '10',
            week1WeightKg: 37.5,
            week2WeightKg: 40,
            targetLoadHint: 'Elbow tendon health',
            category: 'accessory',
          },
          {
            name: 'Overhead Cable Triceps Extension',
            sets: 3,
            reps: '12',
            week1WeightKg: 30,
            week2WeightKg: 32.5,
            targetLoadHint: 'Neutral neck',
            category: 'accessory',
          },
          {
            name: 'Face Pulls & Chin Tucks',
            sets: 3,
            reps: '15',
            week1WeightKg: 15,
            week2WeightKg: 15,
            targetLoadHint: 'Strict neck care',
            category: 'mobility',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Gym 5: Light Pump (Lats/Arms) + Park Run 2 Dress Rehearsal',
        focus: 'hybrid',
        runPrescription: {
          runType: 'tempo',
          summary: 'Park Run 2: 4 km @ 4:32/km + 2 km easy',
          targetPace: '4:32 /km',
          distanceKm: 6,
        },
        exercises: [
          {
            name: 'Wide-Grip Lat Pulldown',
            sets: 3,
            reps: '10',
            week1WeightKg: 75,
            week2WeightKg: 75,
            targetLoadHint: 'Crisp blood flow, RPE 7',
            category: 'accessory',
          },
          {
            name: 'DB Hammer Curls',
            sets: 3,
            reps: '12',
            week1WeightKg: 18,
            week2WeightKg: 18,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Easy arm pump',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Full Rest',
        focus: 'recovery',
        exercises: [
          {
            name: 'Ankle & Neck Mobility',
            sets: 1,
            reps: '15 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Easy',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
    ],
  },
  {
    blockNumber: 6,
    weekNumbers: [11, 12],
    weeksLabel: 'Weeks 11–12',
    phaseName: 'Taper & 3-Month Goal Testing',
    coachingFocus:
      'Week 11: Deload & crisp openers. Week 12: Test your 3-month goals — 200 kg Deadlift, 160 kg Squat, 100 kg Bench, and 4:30/km 5K!',
    strengthProgression: 'W11 Openers (180 / 145 / 90 kg) → W12 Goal PRs (200 / 160 / 100 kg)',
    runningProgression: '1 Gym Shakeout + 2 Park Runs → 5K Time Trial @ 4:30/km',
    big3Targets: {
      deadlift: [180, 200],
      squat: [145, 160],
      bench: [90, 100],
    },
    days: [
      {
        dayIndex: 0,
        dayName: 'Mon',
        title: 'Gym 1: Squat & Bench Opener (W11) / Goal Test (W12)',
        focus: 'strength',
        exercises: [
          {
            name: 'Back Squat (Goal Test)',
            sets: 2,
            reps: '1',
            week1WeightKg: 145,
            week2WeightKg: 160,
            targetLoadHint: 'W11 opener → W12 160 kg PR!',
            category: 'strength',
            ankleFocus: true,
          },
          {
            name: 'Barbell Bench Press (Goal Test)',
            sets: 2,
            reps: '1',
            week1WeightKg: 90,
            week2WeightKg: 100,
            targetLoadHint: 'W11 opener → W12 100 kg PR!',
            category: 'strength',
          },
        ],
      },
      {
        dayIndex: 1,
        dayName: 'Tue',
        title: 'Gym 2: Light Back/Arms Flush + Gym Shakeout Run',
        focus: 'hybrid',
        runPrescription: {
          runType: 'easy',
          summary: '4 km very easy treadmill + 4 × 100m strides',
          targetPace: '5:20 /km',
          distanceKm: 4,
        },
        exercises: [
          {
            name: 'Seated Cable Row (Light Flush)',
            sets: 2,
            reps: '10',
            week1WeightKg: 55,
            week2WeightKg: 50,
            targetLoadHint: 'Zero fatigue, RPE 6',
            category: 'accessory',
          },
          {
            name: 'Cable Biceps & Triceps Superset',
            sets: 2,
            reps: '12',
            week1WeightKg: 20,
            week2WeightKg: 20,
            targetLoadHint: 'Light pump only',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 2,
        dayName: 'Wed',
        title: 'Park Run 1: Sharp Strides + Mobility',
        focus: 'running',
        runPrescription: {
          runType: 'easy',
          summary: '3 km easy + 4 × 200m crisp @ 4:25/km',
          targetPace: '4:25 /km strides',
          distanceKm: 4,
        },
        exercises: [
          {
            name: 'Ankle Mobility & Light Stretch',
            sets: 1,
            reps: '15 min',
            week1WeightKg: 0,
            week2WeightKg: 0,
            weightUnitLabel: 'BW',
            targetLoadHint: 'Relaxed',
            category: 'mobility',
            ankleFocus: true,
          },
        ],
      },
      {
        dayIndex: 3,
        dayName: 'Thu',
        title: 'Gym 3: Deadlift Opener (W11) / 200 kg Goal Test (W12)',
        focus: 'strength',
        exercises: [
          {
            name: 'Conventional Deadlift (Goal Test)',
            sets: 2,
            reps: '1',
            week1WeightKg: 180,
            week2WeightKg: 200,
            targetLoadHint: 'W11 crisp opener → W12 200 kg PR!',
            category: 'strength',
          },
        ],
      },
      {
        dayIndex: 4,
        dayName: 'Fri',
        title: 'Gym 4: Light Upper Pump (DB Press, Lats, Arms)',
        focus: 'strength',
        exercises: [
          {
            name: 'Incline Neutral-Grip DB Press (Light)',
            sets: 2,
            reps: '8',
            week1WeightKg: 26,
            week2WeightKg: 24,
            weightUnitLabel: 'DBs',
            targetLoadHint: 'Keep muscles crisp, RPE 6',
            category: 'accessory',
            neckCaution: true,
          },
          {
            name: 'Lat Pulldown (Light)',
            sets: 2,
            reps: '10',
            week1WeightKg: 55,
            week2WeightKg: 50,
            targetLoadHint: 'Easy blood flow',
            category: 'accessory',
          },
        ],
      },
      {
        dayIndex: 5,
        dayName: 'Sat',
        title: 'Park Run 2: 5K Time Trial (4:30/km Goal Test)',
        focus: 'running',
        runPrescription: {
          runType: 'tempo',
          summary: '5 km all-out park time trial (target 22:30)',
          targetPace: '4:30 /km',
          distanceKm: 5,
        },
        exercises: [],
      },
      {
        dayIndex: 6,
        dayName: 'Sun',
        title: 'Celebrate with Weekly Paneer / Chole Feast',
        focus: 'recovery',
        exercises: [],
      },
    ],
  },
];
