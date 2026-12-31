import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Dumbbell,
  Loader2,
  Plus,
  RefreshCw,
  Salad,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AthleteProfile,
  BiWeeklyBlock,
  DietPreferenceType,
  ExerciseRpeMax,
  OnboardingProfileInput,
  PlannedDietDay,
  TimelineSuggestion,
} from '../types';
import {
  estimate1RMFromRpe,
  generateCustomPlans,
  suggestTimelineAndMacros,
} from '../services/planGeneratorService';
import { formatPace, parsePaceToSeconds } from '../utils/format';

interface OnboardingWizardProps {
  profile: AthleteProfile;
  canCancel?: boolean;
  onCancel?: () => void;
  onComplete: (payload: {
    inputs: OnboardingProfileInput;
    plannedWeeks: number;
    dailyMacroTargets: AthleteProfile['dailyMacroTargets'];
    trainingPlan: BiWeeklyBlock[];
    dietPlan: PlannedDietDay[];
    safetyNotes: string[];
  }) => Promise<void>;
}

const TRAINING_STYLE_OPTIONS = [
  'Barbell Strength',
  'Hybrid Running',
  'Hypertrophy',
  'Calisthenics',
  'Mobility & Prehab',
];

const INJURY_OPTIONS = [
  'Left Ankle',
  'Neck / Cervical',
  'Lower Back',
  'Shoulder',
  'Knee',
  'Wrist / Elbow',
];

const FOOD_ROUTINE_OPTIONS = [
  'Wraps & Salads',
  'Indian Home-Cooked',
  'Quick Meal Prep',
  'Bowls & Smoothies',
  'Budget Student',
];

function buildInitialInputs(profile: AthleteProfile): OnboardingProfileInput {
  if (profile.onboardingInputs) {
    return profile.onboardingInputs;
  }
  return {
    name: profile.name || 'Athlete',
    currentWeightKg: profile.currentStats.weightKg || 65,
    currentBodyFatPct: profile.currentStats.bodyFatPct || 17,
    runPaceSecPerKm: profile.currentStats.runPaceSecPerKm || 330,
    rpeMaxes: [
      { name: 'Deadlift', weightKg: profile.currentStats.deadliftKg || 140, reps: 1, rpe: 9.5 },
      { name: 'Back Squat', weightKg: profile.currentStats.squatKg || 120, reps: 1, rpe: 9.5 },
      { name: 'Bench Press', weightKg: profile.currentStats.benchKg || 80, reps: 1, rpe: 9.5 },
    ],
    trainingStyles: ['Barbell Strength', 'Hybrid Running'],
    preferredExercises: 'Deadlift, Back Squat, Bench Press, Weighted Pull-Ups, Dips, 5K/10K Runs',
    daysPerWeek: 5,
    injuries: [],
    injuryNotesText: (profile.injuryNotes || []).join('; '),
    dietPreference: 'pure_veg',
    dairyAllowed: true,
    foodRoutineStyles: ['Wraps & Salads', 'Budget Student'],
    foodRoutineNotes: 'Once a week curry meal, quick high-protein wraps/salads on weekdays',
    mealsPerDay: 4,
    weeklyBudgetGBP: 45,
    goals: {
      deadliftKg: profile.goals3Month.deadliftKg || 180,
      squatKg: profile.goals3Month.squatKg || 150,
      benchKg: profile.goals3Month.benchKg || 100,
      runPaceSecPerKm: profile.goals3Month.runPaceSecPerKm || 270,
      weightKg: profile.goals3Month.weightKg || 67,
      bodyFatPct: profile.goals3Month.bodyFatPct || 13,
      summary: 'Build Big-3 strength while getting faster at running and staying lean.',
    },
  };
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  profile,
  canCancel = false,
  onCancel,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [inputs, setInputs] = useState<OnboardingProfileInput>(() => buildInitialInputs(profile));
  const [runPaceText, setRunPaceText] = useState(() => formatPace(inputs.runPaceSecPerKm));
  const [goalPaceText, setGoalPaceText] = useState(() => formatPace(inputs.goals.runPaceSecPerKm));
  const [newExName, setNewExName] = useState('');

  // Step 3: Timeline & Macro suggestion
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<TimelineSuggestion | null>(null);
  const [plannedWeeks, setPlannedWeeks] = useState<number>(profile.plannedWeeks || 12);
  const [macros, setMacros] = useState<AthleteProfile['dailyMacroTargets']>(
    profile.dailyMacroTargets
  );

  // Step 4: Generated & Editable Plan
  const [generating, setGenerating] = useState(false);
  const [generatedTraining, setGeneratedTraining] = useState<BiWeeklyBlock[]>([]);
  const [generatedDiet, setGeneratedDiet] = useState<PlannedDietDay[]>([]);
  const [usedAiPlan, setUsedAiPlan] = useState(false);
  const [previewTab, setPreviewTab] = useState<'training' | 'diet'>('training');
  const [previewBlockIdx, setPreviewBlockIdx] = useState(0);
  const [previewDayIdx, setPreviewDayIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTag = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const updateRpeMax = (idx: number, patch: Partial<ExerciseRpeMax>) => {
    setInputs((prev) => ({
      ...prev,
      rpeMaxes: prev.rpeMaxes.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    }));
  };

  const addRpeMax = () => {
    if (!newExName.trim()) return;
    setInputs((prev) => ({
      ...prev,
      rpeMaxes: [
        ...prev.rpeMaxes,
        { name: newExName.trim(), weightKg: 40, reps: 5, rpe: 8.5 },
      ],
    }));
    setNewExName('');
  };

  const removeRpeMax = (idx: number) => {
    setInputs((prev) => ({
      ...prev,
      rpeMaxes: prev.rpeMaxes.filter((_, i) => i !== idx),
    }));
  };

  const handleCalculateSuggestion = async () => {
    setSuggesting(true);
    setError(null);
    try {
      const normalized: OnboardingProfileInput = {
        ...inputs,
        runPaceSecPerKm: parsePaceToSeconds(runPaceText) || inputs.runPaceSecPerKm,
        goals: {
          ...inputs.goals,
          runPaceSecPerKm: parsePaceToSeconds(goalPaceText) || inputs.goals.runPaceSecPerKm,
        },
      };
      setInputs(normalized);
      const res = await suggestTimelineAndMacros(normalized);
      setSuggestion(res);
      setPlannedWeeks(res.suggestedWeeks);
      setMacros(res.dailyMacroTargets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not calculate timeline.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleGeneratePlan = async () => {
    setGenerating(true);
    setError(null);
    try {
      const normalized: OnboardingProfileInput = {
        ...inputs,
        runPaceSecPerKm: parsePaceToSeconds(runPaceText) || inputs.runPaceSecPerKm,
        goals: {
          ...inputs.goals,
          runPaceSecPerKm: parsePaceToSeconds(goalPaceText) || inputs.goals.runPaceSecPerKm,
        },
      };
      setInputs(normalized);
      const res = await generateCustomPlans(normalized, plannedWeeks, macros);
      setGeneratedTraining(res.trainingPlan);
      setGeneratedDiet(res.dietPlan);
      setUsedAiPlan(res.usedAi);
      setPreviewBlockIdx(0);
      setPreviewDayIdx(0);
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate plan.');
    } finally {
      setGenerating(false);
    }
  };

  const updateGeneratedExercise = (
    blockIdx: number,
    dayIdx: number,
    exIdx: number,
    patch: Partial<BiWeeklyBlock['days'][number]['exercises'][number]>
  ) => {
    setGeneratedTraining((prev) =>
      prev.map((b, bi) =>
        bi !== blockIdx
          ? b
          : {
              ...b,
              days: b.days.map((d, di) =>
                di !== dayIdx
                  ? d
                  : {
                      ...d,
                      exercises: d.exercises.map((ex, ei) =>
                        ei !== exIdx ? ex : { ...ex, ...patch }
                      ),
                    }
              ),
            }
      )
    );
  };

  const removeGeneratedExercise = (blockIdx: number, dayIdx: number, exIdx: number) => {
    setGeneratedTraining((prev) =>
      prev.map((b, bi) =>
        bi !== blockIdx
          ? b
          : {
              ...b,
              days: b.days.map((d, di) =>
                di !== dayIdx
                  ? d
                  : { ...d, exercises: d.exercises.filter((_, ei) => ei !== exIdx) }
              ),
            }
      )
    );
  };

  const updateGeneratedMeal = (
    dayIdx: number,
    mealIdx: number,
    patch: Partial<PlannedDietDay['meals'][number]>
  ) => {
    setGeneratedDiet((prev) =>
      prev.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              meals: d.meals.map((m, mi) => (mi !== mealIdx ? m : { ...m, ...patch })),
            }
      )
    );
  };

  const removeGeneratedMeal = (dayIdx: number, mealIdx: number) => {
    setGeneratedDiet((prev) =>
      prev.map((d, di) =>
        di !== dayIdx ? d : { ...d, meals: d.meals.filter((_, mi) => mi !== mealIdx) }
      )
    );
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onComplete({
        inputs,
        plannedWeeks,
        dailyMacroTargets: macros,
        trainingPlan: generatedTraining,
        dietPlan: generatedDiet,
        safetyNotes: suggestion?.safetyNotes || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your custom plan.');
      setSaving(false);
    }
  };

  const activePreviewBlock = generatedTraining[previewBlockIdx] || generatedTraining[0];
  const activePreviewTrainDay =
    activePreviewBlock?.days[previewDayIdx] || activePreviewBlock?.days[0];
  const activePreviewDietDay = generatedDiet[previewDayIdx] || generatedDiet[0];

  return (
    <div className="min-h-dvh bg-[#090b10] pb-[max(2rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#090b10]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
              <Activity className="h-4 w-4 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Plan Builder</div>
              <div className="text-[10px] text-zinc-400">Step {step} of 4</div>
            </div>
          </div>

          {canCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 active:bg-zinc-800"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          )}
        </div>

        {/* Step progress bar */}
        <div className="mx-auto mt-2.5 grid max-w-2xl grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1 rounded-full transition ${
                n <= step ? 'bg-emerald-500' : 'bg-zinc-800'
              }`}
            />
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* STEP 1: Stats, Exercise RPE Maxes & Training Routine */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white">1. Your Baseline &amp; Exercise RPE Maxes</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="mb-1 block text-[10px] text-zinc-400">Name</label>
                  <input
                    type="text"
                    value={inputs.name}
                    onChange={(e) => setInputs((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={inputs.currentWeightKg}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, currentWeightKg: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Body Fat %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={inputs.currentBodyFatPct}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, currentBodyFatPct: Number(e.target.value) || 0 }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Run Pace (/km)</label>
                  <input
                    type="text"
                    value={runPaceText}
                    onChange={(e) => setRunPaceText(e.target.value)}
                    placeholder="5:30"
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            {/* Exercise RPE Maxes */}
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white">Exercise RPE Maxes</h3>
                <span className="text-[10px] text-zinc-500">Weight × Reps @ RPE (6–10)</span>
              </div>

              <div className="space-y-2">
                {inputs.rpeMaxes.map((m, idx) => {
                  const est1rm = estimate1RMFromRpe(m.weightKg, m.reps, m.rpe);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={m.name}
                          onChange={(e) => updateRpeMax(idx, { name: e.target.value })}
                          className="flex-1 bg-transparent text-xs font-bold text-white focus:outline-none"
                        />
                        <span className="font-mono-num rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Est 1RM: {est1rm} kg
                        </span>
                        {inputs.rpeMaxes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRpeMax(idx)}
                            className="p-1 text-zinc-500 active:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] text-zinc-500">kg</label>
                          <input
                            type="number"
                            step="2.5"
                            value={m.weightKg}
                            onChange={(e) =>
                              updateRpeMax(idx, { weightKg: Number(e.target.value) || 0 })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 text-center text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-500">Reps</label>
                          <input
                            type="number"
                            min={1}
                            value={m.reps}
                            onChange={(e) =>
                              updateRpeMax(idx, { reps: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 text-center text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-500">RPE</label>
                          <input
                            type="number"
                            step="0.5"
                            min={6}
                            max={10}
                            value={m.rpe}
                            onChange={(e) =>
                              updateRpeMax(idx, {
                                rpe: Math.min(10, Math.max(6, Number(e.target.value) || 8)),
                              })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 text-center text-xs text-amber-300"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExName}
                  onChange={(e) => setNewExName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addRpeMax())}
                  placeholder="Add exercise (e.g. Weighted Pull-Up, OHP)..."
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={addRpeMax}
                  className="flex items-center gap-1 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Training Styles & Exercises */}
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white">Training Style &amp; Days/Week</h3>
                <span className="font-mono-num text-xs font-bold text-emerald-300">
                  {inputs.daysPerWeek} days/wk
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TRAINING_STYLE_OPTIONS.map((style) => {
                  const active = inputs.trainingStyles.includes(style);
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() =>
                        setInputs((p) => ({
                          ...p,
                          trainingStyles: toggleTag(p.trainingStyles, style),
                        }))
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'border border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {style}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[3, 4, 5, 6, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setInputs((p) => ({ ...p, daysPerWeek: d }))}
                    className={`rounded-xl py-2 text-xs font-bold ${
                      inputs.daysPerWeek === d
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'border border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-zinc-400">
                  Kind of exercises you do / equipment available
                </label>
                <textarea
                  rows={2}
                  value={inputs.preferredExercises}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, preferredExercises: e.target.value }))
                  }
                  placeholder="e.g. Barbell compounds, kettlebells, weighted calisthenics, park runs..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-white"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-zinc-950 active:bg-emerald-400"
            >
              Next: Injuries &amp; Diet <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* STEP 2: Injuries, Diet Preferences & Food Routine */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white">2. Injuries &amp; Limitations</h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INJURY_OPTIONS.map((inj) => {
                  const active = inputs.injuries.includes(inj);
                  return (
                    <button
                      key={inj}
                      type="button"
                      onClick={() =>
                        setInputs((p) => ({ ...p, injuries: toggleTag(p.injuries, inj) }))
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-amber-400 text-zinc-950'
                          : 'border border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {inj}
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={2}
                value={inputs.injuryNotesText}
                onChange={(e) => setInputs((p) => ({ ...p, injuryNotesText: e.target.value }))}
                placeholder="Any specific injury details, pain triggers, or mobility notes..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-white"
              />
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Salad className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-white">Diet Preferences &amp; Food Routine</h2>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    ['pure_veg', 'Pure Veg'],
                    ['eggetarian', 'Eggetarian'],
                    ['vegan', 'Vegan'],
                    ['omnivore', 'Omnivore'],
                  ] as Array<[DietPreferenceType, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setInputs((p) => ({
                        ...p,
                        dietPreference: val,
                        dairyAllowed: val === 'vegan' ? false : p.dairyAllowed,
                      }))
                    }
                    className={`rounded-xl py-2.5 text-xs font-bold transition ${
                      inputs.dietPreference === val
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'border border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-200">
                <span>Dairy allowed (milk, yogurt, paneer, whey)</span>
                <input
                  type="checkbox"
                  checked={inputs.dairyAllowed}
                  onChange={(e) => setInputs((p) => ({ ...p, dairyAllowed: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <div>
                <label className="mb-1.5 block text-[10px] text-zinc-400">
                  Kind of routine in food
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FOOD_ROUTINE_OPTIONS.map((style) => {
                    const active = inputs.foodRoutineStyles.includes(style);
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={() =>
                          setInputs((p) => ({
                            ...p,
                            foodRoutineStyles: toggleTag(p.foodRoutineStyles, style),
                          }))
                        }
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-cyan-400 text-zinc-950'
                            : 'border border-zinc-800 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {style}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Meals / Day</label>
                  <input
                    type="number"
                    min={2}
                    max={6}
                    value={inputs.mealsPerDay}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, mealsPerDay: Number(e.target.value) || 4 }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Weekly Budget (£)</label>
                  <input
                    type="number"
                    min={15}
                    value={inputs.weeklyBudgetGBP}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, weeklyBudgetGBP: Number(e.target.value) || 45 }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={inputs.foodRoutineNotes}
                onChange={(e) => setInputs((p) => ({ ...p, foodRoutineNotes: e.target.value }))}
                placeholder="e.g. Fast weekday wraps, curry once a week, no mushrooms..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-white"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-[#10131a] px-4 py-3.5 text-xs font-bold text-zinc-300"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-zinc-950 active:bg-emerald-400"
              >
                Next: Goals &amp; Timeline <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Goals -> Suggest Weeks (Editable) */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white">3. Your Goals</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Deadlift (kg)</label>
                  <input
                    type="number"
                    value={inputs.goals.deadliftKg}
                    onChange={(e) =>
                      setInputs((p) => ({
                        ...p,
                        goals: { ...p.goals, deadliftKg: Number(e.target.value) || 0 },
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Squat (kg)</label>
                  <input
                    type="number"
                    value={inputs.goals.squatKg}
                    onChange={(e) =>
                      setInputs((p) => ({
                        ...p,
                        goals: { ...p.goals, squatKg: Number(e.target.value) || 0 },
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Bench (kg)</label>
                  <input
                    type="number"
                    value={inputs.goals.benchKg}
                    onChange={(e) =>
                      setInputs((p) => ({
                        ...p,
                        goals: { ...p.goals, benchKg: Number(e.target.value) || 0 },
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Run Pace (/km)</label>
                  <input
                    type="text"
                    value={goalPaceText}
                    onChange={(e) => setGoalPaceText(e.target.value)}
                    placeholder="4:30"
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Weight (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={inputs.goals.weightKg}
                    onChange={(e) =>
                      setInputs((p) => ({
                        ...p,
                        goals: { ...p.goals, weightKg: Number(e.target.value) || 0 },
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Goal Body Fat %</label>
                  <input
                    type="number"
                    step="0.5"
                    value={inputs.goals.bodyFatPct}
                    onChange={(e) =>
                      setInputs((p) => ({
                        ...p,
                        goals: { ...p.goals, bodyFatPct: Number(e.target.value) || 0 },
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={inputs.goals.summary}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, goals: { ...p.goals, summary: e.target.value } }))
                }
                placeholder="Any other goals or event dates..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-white"
              />

              <button
                type="button"
                disabled={suggesting}
                onClick={handleCalculateSuggestion}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300 active:bg-emerald-500/25 disabled:opacity-50"
              >
                {suggesting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {suggesting ? 'Calculating Suggested Weeks...' : 'Suggest Weeks & Daily Macros'}
              </button>
            </div>

            {/* Editable Timeline & Macro Card */}
            <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white">Program Duration (Editable)</h3>
                {suggestion && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {suggestion.usedAi ? 'Gemini Suggested' : 'Smart Estimate'}
                  </span>
                )}
              </div>

              {suggestion && (
                <div className="rounded-xl bg-zinc-900/80 p-3 text-xs text-zinc-300 space-y-1.5">
                  <p>{suggestion.rationale}</p>
                  {suggestion.safetyNotes.map((n, i) => (
                    <div key={i} className="text-[11px] text-amber-300">
                      • {n}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <div>
                  <div className="font-mono-num text-lg font-extrabold text-emerald-300">
                    {plannedWeeks} Weeks
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {Math.ceil(plannedWeeks / 2)} × 2-week progressive blocks
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlannedWeeks((w) => Math.max(4, w - 2))}
                    className="h-9 w-9 rounded-lg bg-zinc-800 text-sm font-bold text-white active:bg-zinc-700"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlannedWeeks((w) => Math.min(24, w + 2))}
                    className="h-9 w-9 rounded-lg bg-zinc-800 text-sm font-bold text-white active:bg-zinc-700"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['calories', 'kcal'],
                    ['proteinG', 'Prot (g)'],
                    ['carbsG', 'Carbs (g)'],
                    ['fatG', 'Fat (g)'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-[10px] text-zinc-500">{label}</label>
                    <input
                      type="number"
                      value={macros[key]}
                      onChange={(e) =>
                        setMacros((m) => ({ ...m, [key]: Number(e.target.value) || 0 }))
                      }
                      className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-xs text-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-[#10131a] px-4 py-3.5 text-xs font-bold text-zinc-300"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={handleGeneratePlan}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-zinc-950 active:bg-emerald-400 disabled:opacity-50"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {generating ? 'Generating Your Plan...' : `Generate ${plannedWeeks}-Week Plan`}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Review & Edit Generated Plan */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs">
              <div>
                <div className="font-bold text-white">
                  Your {plannedWeeks}-Week Plan is Ready ({usedAiPlan ? 'AI Generated' : 'Smart Plan'})
                </div>
                <div className="text-[11px] text-emerald-200/80">
                  Review &amp; edit any exercise weights or meals before saving.
                </div>
              </div>
              <button
                type="button"
                disabled={generating}
                onClick={handleGeneratePlan}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
                Regen
              </button>
            </div>

            {/* Training / Diet Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-[#10131a] p-1">
              <button
                type="button"
                onClick={() => setPreviewTab('training')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                  previewTab === 'training' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                <Dumbbell className="h-3.5 w-3.5" /> Exercises ({generatedTraining.length} Blocks)
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('diet')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                  previewTab === 'diet' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                <Salad className="h-3.5 w-3.5" /> Diet Plan (7 Days)
              </button>
            </div>

            {/* Exercise Plan Editor */}
            {previewTab === 'training' && activePreviewBlock && activePreviewTrainDay && (
              <div className="space-y-3">
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                  {generatedTraining.map((b, bi) => (
                    <button
                      key={b.blockNumber}
                      type="button"
                      onClick={() => setPreviewBlockIdx(bi)}
                      className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        previewBlockIdx === bi
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-800 bg-[#10131a] text-zinc-400'
                      }`}
                    >
                      B{b.blockNumber} · W{b.weekNumbers[0]}-{b.weekNumbers[1]}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {activePreviewBlock.days.map((d, di) => (
                    <button
                      key={d.dayName}
                      type="button"
                      onClick={() => setPreviewDayIdx(di)}
                      className={`rounded-xl py-2 text-xs font-bold ${
                        previewDayIdx === di
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'border border-zinc-800 bg-[#10131a] text-zinc-400'
                      }`}
                    >
                      {d.dayName}
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-white">{activePreviewTrainDay.title}</div>
                  {activePreviewTrainDay.exercises.length === 0 ? (
                    <div className="text-xs text-zinc-500">Recovery / Run day.</div>
                  ) : (
                    activePreviewTrainDay.exercises.map((ex, ei) => (
                      <div
                        key={ei}
                        className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={ex.name}
                            onChange={(e) =>
                              updateGeneratedExercise(previewBlockIdx, previewDayIdx, ei, {
                                name: e.target.value,
                              })
                            }
                            className="flex-1 bg-transparent text-xs font-bold text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              removeGeneratedExercise(previewBlockIdx, previewDayIdx, ei)
                            }
                            className="p-1 text-zinc-500 active:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          <div>
                            <label className="text-[9px] text-zinc-500">Sets</label>
                            <input
                              type="number"
                              value={ex.sets}
                              onChange={(e) =>
                                updateGeneratedExercise(previewBlockIdx, previewDayIdx, ei, {
                                  sets: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-zinc-500">Reps</label>
                            <input
                              type="text"
                              value={ex.reps}
                              onChange={(e) =>
                                updateGeneratedExercise(previewBlockIdx, previewDayIdx, ei, {
                                  reps: e.target.value,
                                })
                              }
                              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-zinc-500">W{activePreviewBlock.weekNumbers[0]} kg</label>
                            <input
                              type="number"
                              step="2.5"
                              value={ex.week1WeightKg}
                              onChange={(e) =>
                                updateGeneratedExercise(previewBlockIdx, previewDayIdx, ei, {
                                  week1WeightKg: Number(e.target.value) || 0,
                                })
                              }
                              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-emerald-300"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-zinc-500">W{activePreviewBlock.weekNumbers[1]} kg</label>
                            <input
                              type="number"
                              step="2.5"
                              value={ex.week2WeightKg}
                              onChange={(e) =>
                                updateGeneratedExercise(previewBlockIdx, previewDayIdx, ei, {
                                  week2WeightKg: Number(e.target.value) || 0,
                                })
                              }
                              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-cyan-300"
                            />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Diet Plan Editor */}
            {previewTab === 'diet' && activePreviewDietDay && (
              <div className="space-y-3">
                <div className="grid grid-cols-7 gap-1">
                  {generatedDiet.map((d, di) => (
                    <button
                      key={d.dayName}
                      type="button"
                      onClick={() => setPreviewDayIdx(di)}
                      className={`rounded-xl py-2 text-xs font-bold ${
                        previewDayIdx === di
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'border border-zinc-800 bg-[#10131a] text-zinc-400'
                      }`}
                    >
                      {d.dayName}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {activePreviewDietDay.meals.map((meal, mi) => (
                    <div
                      key={meal.id}
                      className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase text-emerald-400">
                          {meal.slot}
                        </span>
                        <input
                          type="text"
                          value={meal.name}
                          onChange={(e) =>
                            updateGeneratedMeal(previewDayIdx, mi, { name: e.target.value })
                          }
                          className="flex-1 bg-transparent text-xs font-bold text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeGeneratedMeal(previewDayIdx, mi)}
                          className="p-1 text-zinc-500 active:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        <div>
                          <label className="text-[9px] text-zinc-500">kcal</label>
                          <input
                            type="number"
                            value={meal.calories}
                            onChange={(e) =>
                              updateGeneratedMeal(previewDayIdx, mi, {
                                calories: Number(e.target.value) || 0,
                              })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-zinc-500">Prot (g)</label>
                          <input
                            type="number"
                            value={meal.proteinG}
                            onChange={(e) =>
                              updateGeneratedMeal(previewDayIdx, mi, {
                                proteinG: Number(e.target.value) || 0,
                              })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-emerald-300"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-zinc-500">Carb (g)</label>
                          <input
                            type="number"
                            value={meal.carbsG}
                            onChange={(e) =>
                              updateGeneratedMeal(previewDayIdx, mi, {
                                carbsG: Number(e.target.value) || 0,
                              })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-cyan-300"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-zinc-500">Fat (g)</label>
                          <input
                            type="number"
                            value={meal.fatG}
                            onChange={(e) =>
                              updateGeneratedMeal(previewDayIdx, mi, {
                                fatG: Number(e.target.value) || 0,
                              })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-center text-xs text-amber-300"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-[#10131a] px-4 py-3.5 text-xs font-bold text-zinc-300"
              >
                <ArrowLeft className="h-4 w-4" /> Edit Inputs
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-zinc-950 active:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {saving ? 'Saving Plan...' : 'Save Plan & Start Tracking'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
