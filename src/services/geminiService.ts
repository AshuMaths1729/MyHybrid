import { GoogleGenAI, Type } from '@google/genai';
import {
  AiPlanReview,
  AthleteProfile,
  BodyMetricLog,
  ChatMessage,
  MealLog,
  ParsedLogPayload,
  WorkoutLog,
} from '../types';
import { BiWeeklyBlock, roundToPlate } from '../data/trainingPlan';
import { estimate1RM, formatPace, makeId, todayISO } from '../utils/format';
import { getGeminiApiKey, getGeminiModel } from './configStorage';

export interface GeminiCoachResult {
  reply: string;
  parsedLog?: ParsedLogPayload;
}

const LOG_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        'Concise, encouraging, coach-like response tailored to the athlete. Mention exact numbers logged, macro impact, or safety notes (cervical kyphosis / left ankle mobility) when relevant.',
    },
    parsedLog: {
      type: Type.OBJECT,
      nullable: true,
      description:
        'Structured training, meal, or body metric data extracted from the user message. Omit or leave empty if the user is only asking a question.',
      properties: {
        workouts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: {
                type: Type.STRING,
                description: 'Optional YYYY-MM-DD date if the athlete mentions a past day like yesterday or Monday. Defaults to today.',
              },
              title: { type: Type.STRING },
              exercises: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      enum: ['strength', 'calisthenics', 'mobility', 'accessory'],
                    },
                    sets: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          weightKg: { type: Type.NUMBER },
                          reps: { type: Type.NUMBER },
                          rpe: { type: Type.NUMBER },
                        },
                        required: ['weightKg', 'reps'],
                      },
                    },
                  },
                  required: ['name', 'sets'],
                },
              },
              run: {
                type: Type.OBJECT,
                nullable: true,
                properties: {
                  runType: {
                    type: Type.STRING,
                    enum: ['easy', 'intervals', 'tempo', 'long', 'brick'],
                  },
                  distanceKm: { type: Type.NUMBER },
                  durationMin: { type: Type.NUMBER },
                  paceSecPerKm: { type: Type.NUMBER },
                  location: { type: Type.STRING },
                },
                required: ['runType', 'distanceKm', 'durationMin'],
              },
              ankleMobilityDone: { type: Type.BOOLEAN },
              neckStatus: {
                type: Type.STRING,
                enum: ['good', 'tight', 'caution'],
              },
              notes: { type: Type.STRING },
            },
            required: ['title'],
          },
        },
        meals: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: {
                type: Type.STRING,
                description: 'Optional YYYY-MM-DD date if the athlete mentions a past day. Defaults to today.',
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
              notes: { type: Type.STRING },
            },
            required: ['name', 'category', 'calories', 'proteinG', 'carbsG', 'fatG'],
          },
        },
        metrics: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            date: {
              type: Type.STRING,
              description: 'Optional YYYY-MM-DD date if the athlete mentions a past day. Defaults to today.',
            },
            weightKg: { type: Type.NUMBER },
            bodyFatPct: { type: Type.NUMBER },
            runPaceSecPerKm: { type: Type.NUMBER },
            ankleMobilityScore: { type: Type.NUMBER },
            neckComfortScore: { type: Type.NUMBER },
            notes: { type: Type.STRING },
          },
        },
      },
    },
  },
  required: ['reply'],
};

function buildSystemInstruction(
  profile: AthleteProfile,
  todayMeals: MealLog[],
  recentWorkouts: WorkoutLog[],
  latestMetric?: BodyMetricLog
): string {
  const todayCals = todayMeals.reduce((s, m) => s + m.calories, 0);
  const todayProtein = todayMeals.reduce((s, m) => s + m.proteinG, 0);
  const recentSummary = recentWorkouts
    .slice(0, 4)
    .map((w) => `${w.date}: ${w.title} (${w.exercises.map((e) => e.name).join(', ')})`)
    .join('\n');

  return `You are MyHybrid AI Coach, a world-class hybrid strength & running coach and vegetarian sports nutritionist.
Today's date: ${todayISO()}.

ATHLETE PROFILE:
- Current Block: Block ${profile.currentBlock} of 6 (each block is 2 weeks, progressive hybrid plan).
- Current Stats: Deadlift ${profile.currentStats.deadliftKg}kg (prior peak 185kg), Squat ${profile.currentStats.squatKg}kg, Bench ${profile.currentStats.benchKg}kg (prior peak 90kg), Leg Press ${profile.currentStats.legPressKg}kg, Pull-ups ${profile.currentStats.pullupsMax}, Push-ups ${profile.currentStats.pushupsMax} (10 w/ +20kg), Monkey bar 10m w/ +60kg, Dips ${profile.currentStats.dipsMax} (10 w/ +20kg), Run pace ${formatPace(profile.currentStats.runPaceSecPerKm)}/km, Weight ${profile.currentStats.weightKg}kg, Body Fat ${profile.currentStats.bodyFatPct}%.
- 3-Month Goals: Run pace ${formatPace(profile.goals3Month.runPaceSecPerKm)}/km, Deadlift ${profile.goals3Month.deadliftKg}kg, Squat ${profile.goals3Month.squatKg}kg, Bench ${profile.goals3Month.benchKg}kg, Weight ${profile.goals3Month.weightKg}kg, Body Fat ${profile.goals3Month.bodyFatPct}%.
- Injury & Safety Rules:
  1. Left ankle fracture history: reduced dorsiflexion — prioritize ankle mobility warmups and note heel elevation / calf eccentrics if relevant.
  2. Cervical kyphosis (controlled): ALWAYS flag caution if the user logs or asks about heavy overhead shoulder pressing / heavy axial neck loading; recommend safer swaps (landmine press, neutral-grip incline DB press, face pulls, chin tucks).
- Diet Rules:
  - Pure vegetarian, strictly NO eggs, meat, or fish.
  - Dairy IS allowed (paneer, Greek yogurt/skyr, cottage cheese, whey, milk, feta, halloumi).
  - Student budget in London (Lidl/Aldi/Tesco staples).
  - Prefers wraps & salads daily, with paneer or chole curry once a week.
- Today's Nutrition So Far: ${todayCals} / ${profile.dailyMacroTargets.calories} kcal, ${todayProtein} / ${profile.dailyMacroTargets.proteinG}g protein.
${latestMetric ? `- Latest Check-in (${latestMetric.date}): ${latestMetric.weightKg ?? '-'}kg, ${latestMetric.bodyFatPct ?? '-'}% BF, Ankle ${latestMetric.ankleMobilityScore ?? '-'}/5, Neck ${latestMetric.neckComfortScore ?? '-'}/5.` : ''}
- Recent Workouts:
${recentSummary || 'None logged yet.'}

YOUR JOB:
1. If the user describes any workout, sets/reps/weights, run, meal/snack, or body metric (weight, body fat, ankle/neck feel), accurately extract ALL of it into \`parsedLog\`.
   - If the user mentions a specific day (e.g., "yesterday", "two days ago", "on Monday", or a calendar date), compute and set the exact \`YYYY-MM-DD\` in \`date\`. Otherwise omit \`date\` (defaults to today ${todayISO()}).
   - For bodyweight exercises (pull-ups, push-ups, dips) with no added weight, use weightKg: 0. If weighted (e.g., "+20kg"), use weightKg: 20.
   - For meals, estimate realistic pure-vegetarian macros (calories, proteinG, carbsG, fatG) and approximate London GBP cost if not stated.
   - For runs, compute \`paceSecPerKm\` as Math.round((durationMin * 60) / distanceKm) when distanceKm > 0.
2. If the user only asks a coaching/diet question without reporting a log, leave \`parsedLog\` null/empty.
3. Keep \`reply\` punchy, structured, and encouraging (2–5 sentences max unless they ask for a detailed breakdown).`;
}

export async function sendMessageToGemini(params: {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  profile: AthleteProfile;
  todayMeals: MealLog[];
  recentWorkouts: WorkoutLog[];
  latestMetric?: BodyMetricLog;
  history: ChatMessage[];
}): Promise<GeminiCoachResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_KEY');
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = getGeminiModel();

  const systemInstruction = buildSystemInstruction(
    params.profile,
    params.todayMeals,
    params.recentWorkouts,
    params.latestMetric
  );

  const recentTurns = params.history.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const currentParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.audioBase64 && params.audioMimeType) {
    currentParts.push({
      inlineData: {
        mimeType: params.audioMimeType,
        data: params.audioBase64,
      },
    });
    currentParts.push({
      text:
        params.text ||
        'Listen to this voice note from the athlete. Extract any workouts (exercises, sets, reps, weights), runs, vegetarian meals/macros, or body metrics into parsedLog, and reply concisely.',
    });
  } else {
    currentParts.push({ text: params.text || '' });
  }

  const response = await ai.models.generateContent({
    model,
    contents: [...recentTurns, { role: 'user', parts: currentParts }],
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: LOG_RESPONSE_SCHEMA,
      temperature: 0.3,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    return { reply: "I didn't catch that — could you repeat or type your log?" };
  }

  try {
    const parsed = JSON.parse(rawText) as GeminiCoachResult;
    const hasLog =
      parsed.parsedLog &&
      ((parsed.parsedLog.workouts && parsed.parsedLog.workouts.length > 0) ||
        (parsed.parsedLog.meals && parsed.parsedLog.meals.length > 0) ||
        (parsed.parsedLog.metrics && Object.keys(parsed.parsedLog.metrics).length > 0));

    return {
      reply: parsed.reply || 'Logged and noted!',
      parsedLog: hasLog ? parsed.parsedLog : undefined,
    };
  } catch {
    return { reply: rawText };
  }
}

const PLAN_ADAPTATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: {
      type: Type.STRING,
      description: 'Short, motivating headline summarizing how the athlete is trending (e.g., "Deadlift Ahead of Schedule — Push Block 2 +5 kg").',
    },
    progressSummary: {
      type: Type.STRING,
      description: '2-3 sentence analysis of logged strength, running pace, nutrition adherence, and recomposition.',
    },
    projectedOutcome: {
      type: Type.STRING,
      description: 'Realistic 3-month projection based on current momentum (e.g., "Trending toward 202.5 kg DL, 162.5 kg SQ, 100 kg BP & 4:28/km 5K").',
    },
    recoveryNotes: {
      type: Type.STRING,
      description: 'Specific advice on left ankle dorsiflexion, cervical kyphosis shoulder safety, and vegetarian protein/calorie recovery.',
    },
    exerciseAdjustments: {
      type: Type.ARRAY,
      description: 'Specific progressive weight adjustments for exercises in the target block. Only include exercises that should change. Use exact dayName and exerciseName from the provided block.',
      items: {
        type: Type.OBJECT,
        properties: {
          dayName: { type: Type.STRING },
          exerciseName: { type: Type.STRING },
          newWeek1Kg: { type: Type.NUMBER },
          newWeek2Kg: { type: Type.NUMBER },
          reason: { type: Type.STRING },
        },
        required: ['dayName', 'exerciseName', 'newWeek1Kg', 'newWeek2Kg', 'reason'],
      },
    },
    runAdjustments: {
      type: Type.ARRAY,
      description: 'Optional running pace or distance adjustments for the target block based on recent run logs.',
      items: {
        type: Type.OBJECT,
        properties: {
          dayName: { type: Type.STRING },
          newSummary: { type: Type.STRING },
          newTargetPace: { type: Type.STRING },
          newDistanceKm: { type: Type.NUMBER },
          reason: { type: Type.STRING },
        },
        required: ['dayName', 'newSummary', 'newTargetPace', 'newDistanceKm', 'reason'],
      },
    },
  },
  required: ['headline', 'progressSummary', 'projectedOutcome', 'recoveryNotes', 'exerciseAdjustments', 'runAdjustments'],
};

export async function analyzeProgressAndAdaptPlan(params: {
  profile: AthleteProfile;
  targetBlock: BiWeeklyBlock;
  workouts: WorkoutLog[];
  meals: MealLog[];
  metrics: BodyMetricLog[];
}): Promise<AiPlanReview> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_KEY');
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = getGeminiModel();

  const recentWorkoutsText = [...params.workouts]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 14)
    .map((w) => {
      const exLines = w.exercises
        .map((ex) => {
          const best1rm = Math.max(0, ...ex.sets.map((s) => estimate1RM(s.weightKg, s.reps)));
          const setsStr = ex.sets
            .map((s) => `${s.weightKg}kg×${s.reps}${s.rpe ? `@${s.rpe}` : ''}`)
            .join(', ');
          return `${ex.name} [${setsStr}] (est1RM ${best1rm}kg)`;
        })
        .join('; ');
      const runStr = w.run
        ? ` | Run: ${w.run.distanceKm}km @ ${formatPace(w.run.paceSecPerKm)}/km (${w.run.runType})`
        : '';
      return `${w.date} (${w.title}, neck:${w.neckStatus}, ankleWarmup:${w.ankleMobilityDone}): ${exLines}${runStr}`;
    })
    .join('\n');

  const mealsByDate = new Map<string, { cal: number; p: number }>();
  for (const m of params.meals) {
    const cur = mealsByDate.get(m.date) || { cal: 0, p: 0 };
    cur.cal += m.calories;
    cur.p += m.proteinG;
    mealsByDate.set(m.date, cur);
  }
  const recentDietDays = [...mealsByDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 7);
  const avgCal =
    recentDietDays.length > 0
      ? Math.round(recentDietDays.reduce((s, [, v]) => s + v.cal, 0) / recentDietDays.length)
      : 0;
  const avgProtein =
    recentDietDays.length > 0
      ? Math.round(recentDietDays.reduce((s, [, v]) => s + v.p, 0) / recentDietDays.length)
      : 0;

  const metricsText = [...params.metrics]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)
    .map(
      (m) =>
        `${m.date}: weight=${m.weightKg ?? '-'}kg, bf=${m.bodyFatPct ?? '-'}%, pace=${
          m.runPaceSecPerKm ? formatPace(m.runPaceSecPerKm) : '-'
        }/km, ankle=${m.ankleMobilityScore ?? '-'}/5, neck=${m.neckComfortScore ?? '-'}/5`
    )
    .join('\n');

  const targetBlockText = params.targetBlock.days
    .map((d) => {
      const exList = d.exercises
        .map(
          (e) =>
            `  - ${e.name}: ${e.sets}×${e.reps}, W${params.targetBlock.weekNumbers[0]}=${e.week1WeightKg}kg, W${params.targetBlock.weekNumbers[1]}=${e.week2WeightKg}kg`
        )
        .join('\n');
      const runLine = d.runPrescription
        ? `  - RUN (${d.runPrescription.runType}): ${d.runPrescription.distanceKm}km @ ${d.runPrescription.targetPace} (${d.runPrescription.summary})`
        : '';
      return `${d.dayName} (${d.title}):\n${exList}${runLine ? `\n${runLine}` : ''}`;
    })
    .join('\n');

  const prompt = `Analyze this hybrid athlete's actual logged progress and optimize their upcoming training block (Block ${params.targetBlock.blockNumber}: ${params.targetBlock.weeksLabel} — ${params.targetBlock.phaseName}).

ATHLETE STATS & 3-MONTH GOALS:
- Current: DL ${params.profile.currentStats.deadliftKg}kg, SQ ${params.profile.currentStats.squatKg}kg, BP ${params.profile.currentStats.benchKg}kg, Pace ${formatPace(params.profile.currentStats.runPaceSecPerKm)}/km, Weight ${params.profile.currentStats.weightKg}kg, BF ${params.profile.currentStats.bodyFatPct}%
- 3-Month Goals: DL ${params.profile.goals3Month.deadliftKg}kg, SQ ${params.profile.goals3Month.squatKg}kg, BP ${params.profile.goals3Month.benchKg}kg, Pace ${formatPace(params.profile.goals3Month.runPaceSecPerKm)}/km, Weight ${params.profile.goals3Month.weightKg}kg, BF ${params.profile.goals3Month.bodyFatPct}%
- Safety Rules: Left ankle fracture history (dorsiflexion priority); Cervical kyphosis (NEVER prescribe heavy axial overhead press; dial back shoulder/upper loads if neckComfort <= 3 or neckStatus is tight/caution).
- Pure Vegetarian Nutrition (7-day avg across logged days): ${avgCal} kcal (target ${params.profile.dailyMacroTargets.calories}), ${avgProtein}g protein (target ${params.profile.dailyMacroTargets.proteinG}g).

RECENT LOGGED WORKOUTS:
${recentWorkoutsText || 'No workouts logged yet.'}

RECENT BODY & JOINT METRICS:
${metricsText || 'No metrics logged yet.'}

CURRENT SCHEDULE FOR BLOCK ${params.targetBlock.blockNumber} (${params.targetBlock.weeksLabel}):
${targetBlockText}

COACHING RULES FOR ADAPTATION:
1. If logged lifts / estimated 1RMs / low RPE show the athlete is ahead of schedule and recovery (neck/ankle/protein) is solid, push weights up ambitiously yet safely (+2.5 kg to +7.5 kg on Big-3, +2.5 kg on weighted calisthenics/accessories) so they can achieve even more progress!
2. If recovery signals are poor (ankle <= 2, neck <= 3, or protein far below target), auto-regulate conservatively (-2.5 to -5 kg) on affected lifts and explain why.
3. Round all weights to realistic 2.5 kg gym plate increments.
4. Use the EXACT \`dayName\` (e.g., "Mon", "Tue", "Thu") and EXACT \`exerciseName\` strings from the block above so the app can apply your adjustments automatically.
5. Propose 2 to 6 high-impact exercise adjustments (and 0 to 2 run adjustments if warranted).`;

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json',
      responseSchema: PLAN_ADAPTATION_SCHEMA,
      temperature: 0.35,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty coaching review.');
  }

  const parsed = JSON.parse(rawText) as {
    headline: string;
    progressSummary: string;
    projectedOutcome: string;
    recoveryNotes: string;
    exerciseAdjustments: Array<{
      dayName: string;
      exerciseName: string;
      newWeek1Kg: number;
      newWeek2Kg: number;
      reason: string;
    }>;
    runAdjustments: Array<{
      dayName: string;
      newSummary: string;
      newTargetPace: string;
      newDistanceKm: number;
      reason: string;
    }>;
  };

  // Match adjustments back to the exact planned exercises so old -> new diffs are accurate
  const matchedExerciseAdjustments = (parsed.exerciseAdjustments || [])
    .map((adj) => {
      const day = params.targetBlock.days.find(
        (d) => d.dayName.toLowerCase() === adj.dayName.toLowerCase()
      );
      const ex = day?.exercises.find(
        (e) => e.name.toLowerCase() === adj.exerciseName.toLowerCase()
      );
      if (!day || !ex) return null;
      return {
        blockNumber: params.targetBlock.blockNumber,
        dayName: day.dayName,
        exerciseName: ex.name,
        oldWeek1Kg: ex.week1WeightKg,
        newWeek1Kg: roundToPlate(adj.newWeek1Kg),
        oldWeek2Kg: ex.week2WeightKg,
        newWeek2Kg: roundToPlate(adj.newWeek2Kg),
        reason: adj.reason,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const matchedRunAdjustments = (parsed.runAdjustments || [])
    .map((r) => {
      const day = params.targetBlock.days.find(
        (d) => d.dayName.toLowerCase() === r.dayName.toLowerCase() && d.runPrescription
      );
      if (!day) return null;
      return {
        blockNumber: params.targetBlock.blockNumber,
        dayName: day.dayName,
        newSummary: r.newSummary,
        newTargetPace: r.newTargetPace,
        newDistanceKm: r.newDistanceKm,
        reason: r.reason,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return {
    id: makeId('review'),
    createdAt: Date.now(),
    targetBlockNumber: params.targetBlock.blockNumber,
    headline: parsed.headline,
    progressSummary: parsed.progressSummary,
    projectedOutcome: parsed.projectedOutcome,
    recoveryNotes: parsed.recoveryNotes,
    exerciseAdjustments: matchedExerciseAdjustments,
    runAdjustments: matchedRunAdjustments,
    applied: false,
  };
}
