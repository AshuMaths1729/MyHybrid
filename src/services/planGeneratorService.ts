import { GoogleGenAI, Type } from '@google/genai';
import {
  AthleteProfile,
  BiWeeklyBlock,
  MealCategory,
  OnboardingProfileInput,
  PlannedDay,
  PlannedDietDay,
  PlannedExercise,
  PlannedMeal,
  TimelineSuggestion,
} from '../types';
import { roundToPlate } from '../data/trainingPlan';
import { formatPace } from '../utils/format';
import { getGeminiApiKey, getGeminiModel } from './configStorage';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function estimate1RMFromRpe(weightKg: number, reps: number, rpe: number): number {
  if (weightKg <= 0) return 0;
  const effectiveReps = Math.max(1, reps) + Math.max(0, 10 - Math.min(10, Math.max(6, rpe)));
  if (effectiveReps <= 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + effectiveReps / 30) * 10) / 10;
}

function findRpeMax1RM(input: OnboardingProfileInput, keyword: string, fallback: number): number {
  const match = input.rpeMaxes.find((m) => m.name.toLowerCase().includes(keyword));
  if (!match || match.weightKg <= 0) return fallback;
  return estimate1RMFromRpe(match.weightKg, match.reps, match.rpe);
}

function clampEvenWeeks(raw: number): number {
  const clamped = Math.max(4, Math.min(24, Math.round(raw)));
  return clamped % 2 === 0 ? clamped : Math.min(24, clamped + 1);
}

export function computeDeterministicTimeline(input: OnboardingProfileInput): TimelineSuggestion {
  const dl1RM = findRpeMax1RM(input, 'deadlift', 140);
  const sq1RM = findRpeMax1RM(input, 'squat', 120);
  const bp1RM = findRpeMax1RM(input, 'bench', 70);

  const dlGap = Math.max(0, input.goals.deadliftKg - dl1RM);
  const sqGap = Math.max(0, input.goals.squatKg - sq1RM);
  const bpGap = Math.max(0, input.goals.benchKg - bp1RM);

  // Realistic sustainable weekly 1RM progression rates
  const weeksForDl = dlGap > 0 ? dlGap / 2.75 : 0;
  const weeksForSq = sqGap > 0 ? sqGap / 2.0 : 0;
  const weeksForBp = bpGap > 0 ? bpGap / 1.4 : 0;

  const paceGapSec = Math.max(0, input.runPaceSecPerKm - input.goals.runPaceSecPerKm);
  const weeksForRun = paceGapSec > 0 ? paceGapSec / 5.0 : 0;

  const weightDiff = Math.abs(input.goals.weightKg - input.currentWeightKg);
  const weeksForWeight = weightDiff > 0 ? weightDiff / 0.35 : 0;

  const injuryCount =
    input.injuries.length + (input.injuryNotesText.trim().length > 0 ? 1 : 0);
  const injuryBuffer = injuryCount > 0 ? 2 : 0;

  const rawWeeks = Math.max(
    6,
    weeksForDl,
    weeksForSq,
    weeksForBp,
    weeksForRun,
    weeksForWeight
  ) + injuryBuffer;

  const suggestedWeeks = clampEvenWeeks(rawWeeks);

  // Macros calculation
  const refWeight = Math.max(45, input.currentWeightKg || 65);
  const goalWeight = Math.max(45, input.goals.weightKg || refWeight);
  const isGain = goalWeight > refWeight + 0.5;
  const isCut = goalWeight < refWeight - 0.5;
  const activityMult = input.daysPerWeek >= 6 ? 39 : input.daysPerWeek >= 4 ? 36 : 33;
  const baseCals = Math.round((refWeight * activityMult) / 50) * 50;
  const calories = Math.max(
    1600,
    Math.min(4200, baseCals + (isGain ? 250 : isCut ? -300 : 0))
  );
  const proteinG = Math.round(Math.max(refWeight, goalWeight) * 2.2);
  const fatG = Math.round(refWeight * 1.0);
  const carbsG = Math.max(100, Math.round((calories - proteinG * 4 - fatG * 9) / 4));

  const safetyNotes: string[] = [];
  const allInjuryText = `${input.injuries.join(' ')} ${input.injuryNotesText}`.toLowerCase();
  if (allInjuryText.includes('ankle')) {
    safetyNotes.push('Include 5–8 min ankle dorsiflexion mobility & heel elevation on squats.');
  }
  if (allInjuryText.includes('neck') || allInjuryText.includes('cervical')) {
    safetyNotes.push('Avoid heavy axial overhead pressing; use landmine or neutral-grip incline presses.');
  }
  if (allInjuryText.includes('back') || allInjuryText.includes('lumbar')) {
    safetyNotes.push('Cap hinge RPE at 8.5, brace hard, and include McGill core stability work.');
  }
  if (allInjuryText.includes('shoulder')) {
    safetyNotes.push('Favor neutral-grip DB presses, scapular control, and daily band pull-aparts.');
  }
  if (allInjuryText.includes('knee')) {
    safetyNotes.push('Control squat eccentrics (3s) and warm up with Spanish squats or TKEs.');
  }
  if (safetyNotes.length === 0) {
    safetyNotes.push('Progress primary lifts at 2–3% per 2-week block with RPE 7.5–9 guardrails.');
  }

  const rationaleParts: string[] = [
    `${suggestedWeeks} weeks (${suggestedWeeks / 2} two-week blocks) balances steady strength progression and recovery.`,
  ];
  if (dlGap > 0 || sqGap > 0 || bpGap > 0) {
    rationaleParts.push(
      `Based on your RPE maxes (est. 1RM: DL ${Math.round(dl1RM)}kg, SQ ${Math.round(sq1RM)}kg, BP ${Math.round(bp1RM)}kg), this pace avoids burnout.`
    );
  }
  if (paceGapSec > 0) {
    rationaleParts.push(
      `Allows gradual aerobic & threshold build toward ${formatPace(input.goals.runPaceSecPerKm)}/km.`
    );
  }

  return {
    suggestedWeeks,
    rationale: rationaleParts.join(' '),
    dailyMacroTargets: { calories, proteinG, carbsG, fatG },
    safetyNotes,
    usedAi: false,
  };
}

export async function suggestTimelineAndMacros(
  input: OnboardingProfileInput
): Promise<TimelineSuggestion> {
  const fallback = computeDeterministicTimeline(input);
  const apiKey = getGeminiApiKey();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!apiKey || !isOnline) return fallback;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `You are an elite strength, hybrid-running, and nutrition coach.
Analyze this athlete's onboarding profile and recommend a realistic number of weeks (even number between 4 and 24) to reach their goals safely, plus daily calorie/macro targets and injury safety notes.

Athlete input:
- Current weight: ${input.currentWeightKg} kg, BF: ${input.currentBodyFatPct}%, Run pace: ${formatPace(input.runPaceSecPerKm)}/km
- Exercise RPE maxes: ${input.rpeMaxes.map((m) => `${m.name} ${m.weightKg}kg x ${m.reps} @ RPE ${m.rpe}`).join('; ')}
- Training styles: ${input.trainingStyles.join(', ')} (${input.daysPerWeek} days/week)
- Preferred exercises: ${input.preferredExercises || 'Standard compound + accessory'}
- Injuries/Limitations: ${[...input.injuries, input.injuryNotesText].filter(Boolean).join('; ') || 'None'}
- Diet preference: ${input.dietPreference}, Dairy allowed: ${input.dairyAllowed}, Food routine: ${[...input.foodRoutineStyles, input.foodRoutineNotes].filter(Boolean).join(', ')}
- Goals: DL ${input.goals.deadliftKg}kg, SQ ${input.goals.squatKg}kg, BP ${input.goals.benchKg}kg, Run ${formatPace(input.goals.runPaceSecPerKm)}/km, Weight ${input.goals.weightKg}kg, BF ${input.goals.bodyFatPct}%. Notes: ${input.goals.summary || 'None'}`;

    const response = await ai.models.generateContent({
      model: getGeminiModel(),
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedWeeks: { type: Type.NUMBER },
            rationale: { type: Type.STRING },
            dailyMacroTargets: {
              type: Type.OBJECT,
              properties: {
                calories: { type: Type.NUMBER },
                proteinG: { type: Type.NUMBER },
                carbsG: { type: Type.NUMBER },
                fatG: { type: Type.NUMBER },
              },
              required: ['calories', 'proteinG', 'carbsG', 'fatG'],
            },
            safetyNotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['suggestedWeeks', 'rationale', 'dailyMacroTargets', 'safetyNotes'],
        },
        temperature: 0.3,
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Partial<TimelineSuggestion>;
    if (!parsed.suggestedWeeks || !parsed.dailyMacroTargets) return fallback;

    return {
      suggestedWeeks: clampEvenWeeks(parsed.suggestedWeeks),
      rationale: parsed.rationale || fallback.rationale,
      dailyMacroTargets: {
        calories: Math.round(parsed.dailyMacroTargets.calories || fallback.dailyMacroTargets.calories),
        proteinG: Math.round(parsed.dailyMacroTargets.proteinG || fallback.dailyMacroTargets.proteinG),
        carbsG: Math.round(parsed.dailyMacroTargets.carbsG || fallback.dailyMacroTargets.carbsG),
        fatG: Math.round(parsed.dailyMacroTargets.fatG || fallback.dailyMacroTargets.fatG),
      },
      safetyNotes:
        parsed.safetyNotes && parsed.safetyNotes.length > 0
          ? parsed.safetyNotes
          : fallback.safetyNotes,
      usedAi: true,
    };
  } catch (err) {
    console.warn('Gemini timeline suggestion failed, using deterministic fallback:', err);
    return fallback;
  }
}

function expandWeeklyTemplateToBlocks(
  weeklyDays: PlannedDay[],
  input: OnboardingProfileInput,
  totalWeeks: number
): BiWeeklyBlock[] {
  const numBlocks = Math.max(1, Math.ceil(totalWeeks / 2));
  const dlStart = findRpeMax1RM(input, 'deadlift', 140);
  const sqStart = findRpeMax1RM(input, 'squat', 120);
  const bpStart = findRpeMax1RM(input, 'bench', 70);

  const dlGoal = Math.max(dlStart, input.goals.deadliftKg || dlStart + 15);
  const sqGoal = Math.max(sqStart, input.goals.squatKg || sqStart + 12.5);
  const bpGoal = Math.max(bpStart, input.goals.benchKg || bpStart + 10);

  const phaseNames = [
    'Base & Technique',
    'Strength Accumulation',
    'Force & Capacity',
    'Intensification',
    'Peaking Build',
    'Goal Realization',
  ];

  const blocks: BiWeeklyBlock[] = [];

  for (let b = 0; b < numBlocks; b++) {
    const w1 = b * 2 + 1;
    const w2 = Math.min(totalWeeks, b * 2 + 2);
    const p1 = totalWeeks > 1 ? (w1 - 1) / (totalWeeks - 1) : 1;
    const p2 = totalWeeks > 1 ? (w2 - 1) / (totalWeeks - 1) : 1;

    const dl1 = roundToPlate(dlStart + (dlGoal - dlStart) * p1);
    const dl2 = roundToPlate(dlStart + (dlGoal - dlStart) * p2);
    const sq1 = roundToPlate(sqStart + (sqGoal - sqStart) * p1);
    const sq2 = roundToPlate(sqStart + (sqGoal - sqStart) * p2);
    const bp1 = roundToPlate(bpStart + (bpGoal - bpStart) * p1);
    const bp2 = roundToPlate(bpStart + (bpGoal - bpStart) * p2);

    // Progressive overload factor across blocks (~0% at W1 -> ~15% at final week)
    const mult1 = 1 + p1 * 0.14;
    const mult2 = 1 + p2 * 0.14;

    const pace1 = Math.round(
      input.runPaceSecPerKm -
        (input.runPaceSecPerKm - input.goals.runPaceSecPerKm) * p1
    );

    const days: PlannedDay[] = weeklyDays.map((day, idx) => ({
      ...day,
      dayIndex: idx,
      dayName: DAY_NAMES[idx] || day.dayName,
      runPrescription: day.runPrescription
        ? {
            ...day.runPrescription,
            targetPace: `${formatPace(pace1)}/km`,
            distanceKm: Math.round((day.runPrescription.distanceKm + b * 0.5) * 10) / 10,
          }
        : undefined,
      exercises: day.exercises.map((ex) => {
        const baseW = ex.week1WeightKg || 0;
        if (baseW <= 0) {
          return { ...ex, week1WeightKg: 0, week2WeightKg: 0 };
        }
        const lower = ex.name.toLowerCase();
        let nextW1 = roundToPlate(baseW * mult1);
        let nextW2 = roundToPlate(baseW * mult2);
        if (lower.includes('deadlift') && !lower.includes('romanian') && !lower.includes('rdl')) {
          nextW1 = roundToPlate(dl1 * 0.84);
          nextW2 = roundToPlate(dl2 * 0.86);
        } else if (lower.includes('squat') && !lower.includes('split')) {
          nextW1 = roundToPlate(sq1 * 0.82);
          nextW2 = roundToPlate(sq2 * 0.84);
        } else if (lower.includes('bench') && !lower.includes('db') && !lower.includes('incline')) {
          nextW1 = roundToPlate(bp1 * 0.82);
          nextW2 = roundToPlate(bp2 * 0.84);
        }
        return {
          ...ex,
          week1WeightKg: nextW1,
          week2WeightKg: Math.max(nextW1, nextW2),
        };
      }),
    }));

    blocks.push({
      blockNumber: b + 1,
      weekNumbers: [w1, w2],
      weeksLabel: w1 === w2 ? `Week ${w1}` : `Weeks ${w1}–${w2}`,
      phaseName: phaseNames[Math.min(phaseNames.length - 1, Math.floor((b / numBlocks) * phaseNames.length))],
      coachingFocus:
        b === 0
          ? 'Groove clean technique, injury-safe warm-ups, and consistent volume.'
          : b === numBlocks - 1
          ? 'Peak intensity, sharpen pace, and realize your target numbers.'
          : 'Steady progressive overload across lifts and aerobic work.',
      strengthProgression: `Target 1RM progression: DL ${dl2}kg · SQ ${sq2}kg · BP ${bp2}kg`,
      runningProgression: `Target pace build toward ${formatPace(pace1)}/km`,
      big3Targets: {
        deadlift: [dl1, dl2],
        squat: [sq1, sq2],
        bench: [bp1, bp2],
      },
      days,
    });
  }

  return blocks;
}

function buildDeterministicWeeklyTraining(input: OnboardingProfileInput): PlannedDay[] {
  const dl1RM = findRpeMax1RM(input, 'deadlift', 140);
  const sq1RM = findRpeMax1RM(input, 'squat', 120);
  const bp1RM = findRpeMax1RM(input, 'bench', 70);

  const allInjuries = `${input.injuries.join(' ')} ${input.injuryNotesText}`.toLowerCase();
  const hasAnkle = allInjuries.includes('ankle');
  const hasNeck = allInjuries.includes('neck') || allInjuries.includes('cervical');
  const hasShoulder = allInjuries.includes('shoulder');
  const wantsRunning =
    input.trainingStyles.some((s) => s.toLowerCase().includes('run') || s.toLowerCase().includes('hybrid')) ||
    input.goals.runPaceSecPerKm < input.runPaceSecPerKm;

  const squatName = hasAnkle ? 'Heel-Elevated Back Squat' : 'Barbell Back Squat';
  const ohpName =
    hasNeck || hasShoulder ? 'Half-Kneeling Landmine Press' : 'Standing Overhead Press';
  const inclineName =
    hasNeck || hasShoulder ? 'Neutral-Grip Incline DB Press' : 'Incline Dumbbell Press';

  const makeEx = (
    name: string,
    sets: number,
    reps: string,
    weightKg: number,
    category: PlannedExercise['category'],
    hint: string,
    opts?: { unit?: string; ankleFocus?: boolean; neckCaution?: boolean }
  ): PlannedExercise => ({
    name,
    sets,
    reps,
    week1WeightKg: roundToPlate(weightKg),
    week2WeightKg: roundToPlate(weightKg * 1.025),
    weightUnitLabel: opts?.unit,
    targetLoadHint: hint,
    category,
    ankleFocus: opts?.ankleFocus,
    neckCaution: opts?.neckCaution,
  });

  const days: PlannedDay[] = [
    {
      dayIndex: 0,
      dayName: 'Mon',
      title: 'Lower Strength A (Deadlift Focus)',
      focus: 'strength',
      exercises: [
        makeEx('Conventional Deadlift', 4, '5', dl1RM * 0.8, 'strength', 'RPE 7.5–8'),
        makeEx(squatName, 3, '6', sq1RM * 0.72, 'strength', 'Controlled eccentric', { ankleFocus: hasAnkle }),
        makeEx('Bulgarian Split Squat', 3, '8/leg', 16, 'accessory', 'Balance & stability', { unit: 'DBs' }),
        makeEx(hasAnkle ? 'Standing Calf Raise + Ankle Mobility' : 'Standing Calf Raise', 3, '12', 35, 'accessory', 'Full ROM', { ankleFocus: hasAnkle }),
      ],
    },
    {
      dayIndex: 1,
      dayName: 'Tue',
      title: 'Upper Strength A (Press & Pull)',
      focus: 'strength',
      exercises: [
        makeEx('Barbell Bench Press', 4, '5', bp1RM * 0.8, 'strength', 'RPE 8'),
        makeEx('Weighted Pull-Ups', 4, '6', 10, 'calisthenics', 'Full lock-out', { unit: '+kg' }),
        makeEx(inclineName, 3, '8', bp1RM * 0.28, 'accessory', 'Smooth tempo', { unit: 'DBs' }),
        makeEx('Cable Face Pulls', 3, '15', 20, 'mobility', 'Posture & upper back'),
      ],
    },
    {
      dayIndex: 2,
      dayName: 'Wed',
      title: wantsRunning ? 'Aerobic Tempo / Interval Run' : 'Active Recovery & Mobility',
      focus: wantsRunning ? 'running' : 'recovery',
      runPrescription: wantsRunning
        ? {
            runType: 'intervals',
            summary: '5 km structured intervals / tempo',
            targetPace: `${formatPace(input.runPaceSecPerKm)}/km`,
            distanceKm: 5,
          }
        : undefined,
      exercises: [
        makeEx('Core Bracing & Mobility Flow', 3, '45s', 0, 'mobility', 'Zone 2 recovery', { unit: 'BW' }),
      ],
    },
    {
      dayIndex: 3,
      dayName: 'Thu',
      title: 'Lower Strength B (Squat Focus)',
      focus: 'strength',
      exercises: [
        makeEx(squatName, 4, '5', sq1RM * 0.82, 'strength', 'RPE 8', { ankleFocus: hasAnkle }),
        makeEx('Romanian Deadlift (RDL)', 3, '8', dl1RM * 0.65, 'strength', 'Hamstring hinge'),
        makeEx('Walking Lunges', 3, '10/leg', 15, 'accessory', 'Knee tracking', { unit: 'DBs' }),
      ],
    },
    {
      dayIndex: 4,
      dayName: 'Fri',
      title: 'Upper Hypertrophy & Accessories',
      focus: 'strength',
      exercises: [
        makeEx(ohpName, 3, '8', bp1RM * 0.45, 'strength', 'Controlled press'),
        makeEx('Chest-Supported Row', 4, '10', 30, 'accessory', 'Squeeze mid-back', { unit: 'DBs' }),
        makeEx('Weighted Dips', 3, '8', 10, 'calisthenics', 'Controlled depth', { unit: '+kg' }),
        makeEx('Hammer Curls', 3, '12', 14, 'accessory', 'Clean reps', { unit: 'DBs' }),
      ],
    },
    {
      dayIndex: 5,
      dayName: 'Sat',
      title: wantsRunning ? 'Hybrid Conditioning & Long Run' : 'Full Body Conditioning',
      focus: wantsRunning ? 'hybrid' : 'strength',
      runPrescription: wantsRunning
        ? {
            runType: 'long',
            summary: 'Easy aerobic endurance run',
            targetPace: `${formatPace(input.runPaceSecPerKm + 25)}/km`,
            distanceKm: 6,
          }
        : undefined,
      exercises:
        input.daysPerWeek >= 5
          ? [
              makeEx('Weighted Push-Ups', 3, '12', 15, 'calisthenics', 'Full ROM', { unit: '+kg' }),
              makeEx('Kettlebell Swings', 3, '15', 20, 'accessory', 'Explosive hips'),
            ]
          : [],
    },
    {
      dayIndex: 6,
      dayName: 'Sun',
      title: 'Rest & Mobility Reset',
      focus: 'recovery',
      exercises: [],
    },
  ];

  // Respect daysPerWeek if user wants 3 or 4 training days
  if (input.daysPerWeek <= 3) {
    days[3] = { dayIndex: 3, dayName: 'Thu', title: 'Rest & Mobility', focus: 'recovery', exercises: [] };
    days[5] = { dayIndex: 5, dayName: 'Sat', title: 'Rest & Walk', focus: 'recovery', exercises: [] };
  } else if (input.daysPerWeek === 4) {
    days[5] = { dayIndex: 5, dayName: 'Sat', title: 'Active Rest & Stretch', focus: 'recovery', exercises: [] };
  }

  return days;
}

function buildDeterministicDietPlan(
  input: OnboardingProfileInput,
  macros: AthleteProfile['dailyMacroTargets']
): PlannedDietDay[] {
  const perDayBudget = Math.max(4, (input.weeklyBudgetGBP || 45) / 7);
  const scale = macros.calories / 2500;
  const s = (n: number) => Math.round(n * scale);
  const isVegan = input.dietPreference === 'vegan' || !input.dairyAllowed;
  const isOmni = input.dietPreference === 'omnivore';
  const isEgg = input.dietPreference === 'eggetarian';
  const likesWraps = input.foodRoutineStyles.some((r) => r.toLowerCase().includes('wrap'));
  const likesIndian = input.foodRoutineStyles.some((r) => r.toLowerCase().includes('indian'));

  const breakfastPool = isVegan
    ? [
        { name: 'Pea Protein + Oats + Chia Bowl', cat: 'breakfast' as MealCategory, c: 560, p: 40, cb: 68, f: 14, prep: '80g oats, soy milk, 1.5 scoops plant protein, chia & berries' },
        { name: 'Tofu Scramble & Sourdough Toast', cat: 'breakfast' as MealCategory, c: 520, p: 36, cb: 52, f: 18, prep: '200g firm tofu scrambled with turmeric, spinach & 2 slices toast' },
      ]
    : isEgg
    ? [
        { name: '4-Egg Masala Omelette & Toast', cat: 'breakfast' as MealCategory, c: 540, p: 36, cb: 44, f: 22, prep: '4 whole eggs with onion, spinach, 2 wholemeal slices' },
        { name: 'Whey + Greek Yogurt + Oats Bowl', cat: 'breakfast' as MealCategory, c: 590, p: 46, cb: 68, f: 12, prep: '75g oats, 200g yogurt, 1 scoop whey, berries' },
      ]
    : isOmni
    ? [
        { name: 'Greek Yogurt + Whey + Oats Bowl', cat: 'breakfast' as MealCategory, c: 600, p: 48, cb: 68, f: 13, prep: '80g oats, 200g Greek yogurt, 1 scoop whey, banana' },
        { name: '3 Eggs + Chicken Sausage & Toast', cat: 'breakfast' as MealCategory, c: 560, p: 42, cb: 42, f: 22, prep: '3 eggs scrambled with lean chicken sausage & wholemeal toast' },
      ]
    : [
        { name: 'Whey + Skyr + Peanut Butter Oats', cat: 'breakfast' as MealCategory, c: 610, p: 48, cb: 72, f: 14, prep: '80g oats, 200g skyr/Greek yogurt, 1 scoop whey, 15g PB' },
        { name: 'Paneer Bhurji & Wholemeal Toast', cat: 'breakfast' as MealCategory, c: 560, p: 36, cb: 48, f: 24, prep: '150g low-fat paneer sautéed with spices & 2 slices toast' },
      ];

  const lunchPool = isVegan
    ? [
        { name: likesWraps ? 'Crispy Tofu & Chickpea Protein Wrap' : 'Tofu & Edamame Quinoa Salad Bowl', cat: (likesWraps ? 'wrap' : 'salad') as MealCategory, c: 680, p: 42, cb: 76, f: 20, prep: '200g air-fried tofu, 100g chickpeas/edamame, greens & tahini dressing' },
        { name: 'Soya Chunks & Lentil Power Bowl', cat: 'salad' as MealCategory, c: 660, p: 46, cb: 82, f: 14, prep: '80g soya chunks, cooked lentils, cucumber, tomatoes & lemon' },
      ]
    : isOmni
    ? [
        { name: likesWraps ? 'Grilled Chicken & Feta Protein Wrap' : 'Grilled Chicken & Avocado Salad', cat: (likesWraps ? 'wrap' : 'salad') as MealCategory, c: 680, p: 52, cb: 64, f: 20, prep: '180g chicken breast, mixed greens, wrap/quinoa, light dressing' },
        { name: 'Turkey Mince & Rice Burrito Bowl', cat: 'salad' as MealCategory, c: 710, p: 48, cb: 78, f: 18, prep: '180g lean turkey mince, basmati rice, black beans, salsa' },
      ]
    : [
        { name: likesWraps ? 'High-Protein Paneer & Soya Wrap' : 'Paneer Tikka & Chickpea Salad', cat: (likesWraps ? 'wrap' : 'salad') as MealCategory, c: 700, p: 46, cb: 68, f: 24, prep: '150g paneer + 50g soya chunks, crisp salad & mint yogurt in high-protein wrap' },
        { name: 'Halloumi, Lentil & Feta Crunch Salad', cat: 'salad' as MealCategory, c: 670, p: 40, cb: 62, f: 26, prep: '120g grilled halloumi, 150g lentils, greens, olive oil & lemon' },
      ];

  const snackPool = isVegan
    ? [
        { name: 'Plant Protein Shake + Banana', cat: 'shake' as MealCategory, c: 340, p: 32, cb: 42, f: 5, prep: '1.5 scoops plant protein in soy milk + 1 banana' },
        { name: 'Roasted Edamame & Rice Cakes', cat: 'snack' as MealCategory, c: 320, p: 26, cb: 36, f: 8, prep: '60g roasted edamame + 3 rice cakes with peanut butter' },
      ]
    : [
        { name: '250g Skyr / Greek Yogurt + Whey', cat: 'snack' as MealCategory, c: 330, p: 42, cb: 26, f: 4, prep: '250g 0% skyr mixed with 1 scoop whey & berries' },
        { name: 'Whey Shake + Banana & Almonds', cat: 'shake' as MealCategory, c: 360, p: 32, cb: 38, f: 10, prep: '1 scoop whey in milk + 1 banana + 15g almonds' },
      ];

  const dinnerPool = isVegan
    ? [
        { name: likesIndian ? 'Chole & Tofu Curry with Rice' : 'Tempeh Stir-Fry & Jasmine Rice', cat: (likesIndian ? 'curry' : 'salad') as MealCategory, c: 760, p: 42, cb: 96, f: 20, prep: '200g tofu/tempeh + chickpeas or veggies over 200g cooked rice' },
        { name: 'Red Lentil Pasta & Soya Bolognese', cat: 'salad' as MealCategory, c: 740, p: 46, cb: 92, f: 16, prep: '100g red lentil pasta with spiced soya mince tomato sauce' },
      ]
    : isOmni
    ? [
        { name: 'Salmon, Sweet Potato & Greens', cat: 'salad' as MealCategory, c: 780, p: 46, cb: 74, f: 30, prep: '180g baked salmon fillet, roasted sweet potato, broccoli' },
        { name: likesIndian ? 'Chicken Tikka Curry & Basmati Rice' : 'Steak Strips, Rice & Roasted Veg', cat: (likesIndian ? 'curry' : 'salad') as MealCategory, c: 760, p: 50, cb: 86, f: 22, prep: '180g lean protein with spiced sauce & 220g cooked basmati rice' },
      ]
    : [
        { name: likesIndian ? 'Paneer / Chole Curry & Basmati Rice' : 'Cottage Cheese & Quinoa Protein Bowl', cat: (likesIndian ? 'curry' : 'salad') as MealCategory, c: 760, p: 42, cb: 88, f: 24, prep: '160g paneer or chole simmered in tomato-onion gravy with rice' },
        { name: 'Soya Chunk & Feta Mediterranean Wrap', cat: 'wrap' as MealCategory, c: 720, p: 46, cb: 78, f: 22, prep: '80g spiced soya chunks, 50g feta, roasted peppers & tzatziki wrap' },
      ];

  return DAY_NAMES.map((dayName, idx) => {
    const b = breakfastPool[idx % breakfastPool.length];
    const l = lunchPool[idx % lunchPool.length];
    const sn = snackPool[idx % snackPool.length];
    const d = dinnerPool[idx % dinnerPool.length];

    const meals: PlannedMeal[] = [
      {
        id: `cmeal_${idx}_1`,
        slot: 'Breakfast',
        name: b.name,
        category: b.cat,
        calories: s(b.c),
        proteinG: s(b.p),
        carbsG: s(b.cb),
        fatG: s(b.f),
        costGBP: Number((perDayBudget * 0.22).toFixed(2)),
        prep: b.prep,
      },
      {
        id: `cmeal_${idx}_2`,
        slot: 'Lunch',
        name: l.name,
        category: l.cat,
        calories: s(l.c),
        proteinG: s(l.p),
        carbsG: s(l.cb),
        fatG: s(l.f),
        costGBP: Number((perDayBudget * 0.3).toFixed(2)),
        prep: l.prep,
      },
      {
        id: `cmeal_${idx}_3`,
        slot: 'Snack',
        name: sn.name,
        category: sn.cat,
        calories: s(sn.c),
        proteinG: s(sn.p),
        carbsG: s(sn.cb),
        fatG: s(sn.f),
        costGBP: Number((perDayBudget * 0.18).toFixed(2)),
        prep: sn.prep,
      },
      {
        id: `cmeal_${idx}_4`,
        slot: 'Dinner',
        name: d.name,
        category: d.cat,
        calories: s(d.c),
        proteinG: s(d.p),
        carbsG: s(d.cb),
        fatG: s(d.f),
        costGBP: Number((perDayBudget * 0.3).toFixed(2)),
        prep: d.prep,
      },
    ];

    return {
      dayIndex: idx,
      dayName,
      focusTag: idx % 2 === 0 ? 'Training Fuel' : 'Recovery & Protein',
      meals,
    };
  });
}

export async function generateCustomPlans(
  input: OnboardingProfileInput,
  totalWeeks: number,
  macros: AthleteProfile['dailyMacroTargets']
): Promise<{
  trainingPlan: BiWeeklyBlock[];
  dietPlan: PlannedDietDay[];
  usedAi: boolean;
}> {
  const safeWeeks = clampEvenWeeks(totalWeeks);
  const fallbackWeekly = buildDeterministicWeeklyTraining(input);
  const fallbackTraining = expandWeeklyTemplateToBlocks(fallbackWeekly, input, safeWeeks);
  const fallbackDiet = buildDeterministicDietPlan(input, macros);

  const apiKey = getGeminiApiKey();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!apiKey || !isOnline) {
    return { trainingPlan: fallbackTraining, dietPlan: fallbackDiet, usedAi: false };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `Create a personalized 7-day (Mon..Sun) workout template AND a 7-day (Mon..Sun) diet plan for this athlete.

Athlete Profile:
- Weight: ${input.currentWeightKg}kg, BF: ${input.currentBodyFatPct}%, Run pace: ${formatPace(input.runPaceSecPerKm)}/km
- Exercise RPE Maxes: ${input.rpeMaxes.map((m) => `${m.name}: ${m.weightKg}kg x ${m.reps} @ RPE ${m.rpe}`).join('; ')}
- Training Styles: ${input.trainingStyles.join(', ')} (${input.daysPerWeek} active training days/week; remaining days recovery)
- Preferred Exercises: ${input.preferredExercises || 'Compound barbell + smart accessories'}
- Injuries / Guardrails: ${[...input.injuries, input.injuryNotesText].filter(Boolean).join('; ') || 'None'}
- Diet Preference: ${input.dietPreference} (strictly follow this!), Dairy allowed: ${input.dairyAllowed}
- Food Routine: ${[...input.foodRoutineStyles, input.foodRoutineNotes].filter(Boolean).join(', ') || 'High-protein balanced meals'}
- Weekly Budget: £${input.weeklyBudgetGBP} (~£${(input.weeklyBudgetGBP / 7).toFixed(2)}/day)
- Daily Macro Targets: ${macros.calories} kcal, ${macros.proteinG}g P, ${macros.carbsG}g C, ${macros.fatG}g F
- Program length: ${safeWeeks} weeks toward goals (DL ${input.goals.deadliftKg}kg, SQ ${input.goals.squatKg}kg, BP ${input.goals.benchKg}kg, Run ${formatPace(input.goals.runPaceSecPerKm)}/km, Weight ${input.goals.weightKg}kg).

Return exact JSON with 7 trainingDays (Mon..Sun) using realistic Week 1 working weights in kg, and 7 dietDays (Mon..Sun) with 4 meals/day totaling close to the macro targets.`;

    const response = await ai.models.generateContent({
      model: getGeminiModel(),
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trainingDays: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.NUMBER },
                  dayName: { type: Type.STRING },
                  title: { type: Type.STRING },
                  focus: { type: Type.STRING, enum: ['strength', 'running', 'hybrid', 'recovery'] },
                  runPrescription: {
                    type: Type.OBJECT,
                    nullable: true,
                    properties: {
                      runType: { type: Type.STRING, enum: ['easy', 'intervals', 'tempo', 'long', 'brick'] },
                      summary: { type: Type.STRING },
                      targetPace: { type: Type.STRING },
                      distanceKm: { type: Type.NUMBER },
                    },
                    required: ['runType', 'summary', 'targetPace', 'distanceKm'],
                  },
                  exercises: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        sets: { type: Type.NUMBER },
                        reps: { type: Type.STRING },
                        week1WeightKg: { type: Type.NUMBER },
                        weightUnitLabel: { type: Type.STRING },
                        targetLoadHint: { type: Type.STRING },
                        category: {
                          type: Type.STRING,
                          enum: ['strength', 'calisthenics', 'mobility', 'accessory'],
                        },
                      },
                      required: ['name', 'sets', 'reps', 'week1WeightKg', 'targetLoadHint', 'category'],
                    },
                  },
                },
                required: ['dayIndex', 'dayName', 'title', 'focus', 'exercises'],
              },
            },
            dietDays: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.NUMBER },
                  dayName: { type: Type.STRING },
                  focusTag: { type: Type.STRING },
                  meals: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        slot: {
                          type: Type.STRING,
                          enum: ['Pre-Workout', 'Post-Workout', 'Breakfast', 'Lunch', 'Snack', 'Dinner'],
                        },
                        name: { type: Type.STRING },
                        category: {
                          type: Type.STRING,
                          enum: ['wrap', 'salad', 'curry', 'breakfast', 'shake', 'snack'],
                        },
                        calories: { type: Type.NUMBER },
                        proteinG: { type: Type.NUMBER },
                        carbsG: { type: Type.NUMBER },
                        fatG: { type: Type.NUMBER },
                        costGBP: { type: Type.NUMBER },
                        prep: { type: Type.STRING },
                      },
                      required: [
                        'slot',
                        'name',
                        'category',
                        'calories',
                        'proteinG',
                        'carbsG',
                        'fatG',
                        'costGBP',
                        'prep',
                      ],
                    },
                  },
                },
                required: ['dayIndex', 'dayName', 'focusTag', 'meals'],
              },
            },
          },
          required: ['trainingDays', 'dietDays'],
        },
        temperature: 0.4,
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      trainingDays?: PlannedDay[];
      dietDays?: PlannedDietDay[];
    };

    const validTrainingDays =
      parsed.trainingDays && parsed.trainingDays.length === 7
        ? parsed.trainingDays.map((d, i) => ({
            ...d,
            dayIndex: i,
            dayName: DAY_NAMES[i],
            runPrescription: d.runPrescription || undefined,
            exercises: (d.exercises || []).map((ex) => ({
              ...ex,
              week1WeightKg: roundToPlate(Number(ex.week1WeightKg) || 0),
              week2WeightKg: roundToPlate((Number(ex.week1WeightKg) || 0) * 1.025),
            })),
          }))
        : fallbackWeekly;

    const validDietDays: PlannedDietDay[] =
      parsed.dietDays && parsed.dietDays.length === 7
        ? parsed.dietDays.map((d, i) => ({
            dayIndex: i,
            dayName: DAY_NAMES[i],
            focusTag: d.focusTag || 'Daily Nutrition',
            meals: (d.meals || []).map((m, mi) => ({
              ...m,
              id: `aimeal_${i}_${mi}`,
              calories: Math.round(Number(m.calories) || 400),
              proteinG: Math.round(Number(m.proteinG) || 30),
              carbsG: Math.round(Number(m.carbsG) || 45),
              fatG: Math.round(Number(m.fatG) || 12),
              costGBP: Number((Number(m.costGBP) || 1.5).toFixed(2)),
            })),
          }))
        : fallbackDiet;

    const trainingPlan = expandWeeklyTemplateToBlocks(validTrainingDays, input, safeWeeks);
    return { trainingPlan, dietPlan: validDietDays, usedAi: true };
  } catch (err) {
    console.warn('Gemini plan generation failed, using deterministic fallback:', err);
    return { trainingPlan: fallbackTraining, dietPlan: fallbackDiet, usedAi: false };
  }
}
