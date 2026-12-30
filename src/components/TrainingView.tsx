import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Footprints,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMyHybrid } from '../context/MyHybridContext';
import {
  BIWEEKLY_HYBRID_PLAN,
  LEFT_ANKLE_MOBILITY_PROTOCOL,
  PlannedDay,
  applyPlanOverrides,
  buildPlannedSets,
  formatExercisePrescription,
  getRecommendedRest,
} from '../data/trainingPlan';
import { analyzeProgressAndAdaptPlan } from '../services/geminiService';
import { AiPlanReview, ExerciseLogEntry, RunEntry } from '../types';
import {
  daysAgoISO,
  estimate1RM,
  formatPace,
  formatShortDate,
  makeId,
  todayISO,
} from '../utils/format';

type TrainSubTab = 'plan' | 'log' | 'history';

export const TrainingView: React.FC = () => {
  const {
    profile,
    workouts,
    meals,
    metrics,
    updateProfile,
    addWorkout,
    deleteWorkout,
    applyAiPlanReview,
    resetBlockOverrides,
  } = useMyHybrid();

  const jsDay = new Date().getDay();
  const todayDayIndex = jsDay === 0 ? 6 : jsDay - 1;

  const [subTab, setSubTab] = useState<TrainSubTab>('plan');
  const [selectedBlockNum, setSelectedBlockNum] = useState(profile.currentBlock);
  const [weekOffset, setWeekOffset] = useState<0 | 1>(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState(todayDayIndex);
  const [includeWarmups, setIncludeWarmups] = useState(true);

  // Live Logger state
  const [sessionDate, setSessionDate] = useState(todayISO());
  const [activeTitle, setActiveTitle] = useState('');
  const [exercises, setExercises] = useState<ExerciseLogEntry[]>([]);
  const [includeRun, setIncludeRun] = useState(false);
  const [runType, setRunType] = useState<RunEntry['runType']>('easy');
  const [runDistKm, setRunDistKm] = useState('5');
  const [runDurMin, setRunDurMin] = useState('26');
  const [ankleDone, setAnkleDone] = useState(false);
  const [neckStatus, setNeckStatus] = useState<'good' | 'tight' | 'caution'>('good');
  const [newExerciseName, setNewExerciseName] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  // Gemini Adaptive Coach
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [draftReview, setDraftReview] = useState<AiPlanReview | null>(
    profile.latestAiReview || null
  );

  // Rest Timer
  const [restSeconds, setRestSeconds] = useState(0);
  useEffect(() => {
    if (restSeconds <= 0) return;
    const t = setInterval(() => setRestSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [restSeconds]);

  const effectivePlan = applyPlanOverrides(BIWEEKLY_HYBRID_PLAN, profile.planOverrides);
  const activeBlock =
    effectivePlan.find((b) => b.blockNumber === selectedBlockNum) || effectivePlan[0];
  const activeWeekNumber = activeBlock.weekNumbers[weekOffset];
  const selectedDay = activeBlock.days[selectedDayIdx] || activeBlock.days[0];

  const hasBlockOverrides = Boolean(
    profile.planOverrides &&
      (Object.keys(profile.planOverrides.exercises || {}).some((k) =>
        k.startsWith(`${selectedBlockNum}:`)
      ) ||
        Object.keys(profile.planOverrides.runs || {}).some((k) =>
          k.startsWith(`${selectedBlockNum}:`)
        ))
  );

  const handleAnalyzeWithGemini = async () => {
    setAnalyzing(true);
    setAiError(null);
    try {
      const review = await analyzeProgressAndAdaptPlan({
        profile,
        targetBlock: activeBlock,
        workouts,
        meals,
        metrics,
      });
      setDraftReview(review);
    } catch (err) {
      setAiError(
        err instanceof Error && err.message === 'MISSING_GEMINI_KEY'
          ? 'Add Gemini API key in Settings first.'
          : err instanceof Error
          ? err.message
          : 'Gemini request failed.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyAiReview = async () => {
    if (!draftReview) return;
    await applyAiPlanReview(draftReview);
    setDraftReview({ ...draftReview, applied: true });
  };

  const loadDayIntoLogger = (day: PlannedDay) => {
    setActiveTitle(`W${activeWeekNumber} • ${day.title}`);
    setExercises(
      day.exercises.map((ex) => {
        const rest = getRecommendedRest(ex);
        return {
          id: makeId('ex'),
          name: ex.name,
          category: ex.category,
          restSec: rest.restSec,
          restLabel: rest.restLabel,
          neckCaution: ex.neckCaution,
          ankleFocus: ex.ankleFocus,
          sets: buildPlannedSets(ex, weekOffset, includeWarmups).map((s) => ({
            id: makeId('set'),
            weightKg: s.weightKg,
            reps: s.reps,
            rpe: s.rpe,
            setType: s.setType,
            completed: false,
          })),
        };
      })
    );
    if (day.runPrescription) {
      setIncludeRun(true);
      setRunType(day.runPrescription.runType);
      setRunDistKm(String(day.runPrescription.distanceKm));
      setRunDurMin(String(Math.round(day.runPrescription.distanceKm * 5.2)));
    } else {
      setIncludeRun(false);
    }
    setSubTab('log');
  };

  const addCustomExercise = () => {
    if (!newExerciseName.trim()) return;
    const name = newExerciseName.trim();
    const rest = getRecommendedRest({ name, category: 'strength' });
    setExercises((prev) => [
      ...prev,
      {
        id: makeId('ex'),
        name,
        category: 'strength',
        restSec: rest.restSec,
        restLabel: rest.restLabel,
        sets: [{ id: makeId('set'), weightKg: 60, reps: 5, rpe: 8, completed: false }],
      },
    ]);
    setNewExerciseName('');
  };

  const updateSet = (
    exId: string,
    setId: string,
    patch: Partial<{ weightKg: number; reps: number; completed: boolean }>
  ) => {
    const targetEx = exercises.find((e) => e.id === exId);
    const targetSet = targetEx?.sets.find((s) => s.id === setId);

    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exId
          ? {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            }
          : ex
      )
    );
    if (patch.completed && targetEx) {
      setRestSeconds(targetSet?.setType === 'warmup' ? 60 : targetEx.restSec || 120);
    }
  };

  const addSetToExercise = (exId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: makeId('set'),
              weightKg: last?.weightKg ?? 60,
              reps: last?.reps ?? 5,
              rpe: 8,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const removeExercise = (exId: string) => {
    setExercises((prev) => prev.filter((e) => e.id !== exId));
  };

  const handleSaveWorkout = async () => {
    const dist = Number(runDistKm) || 0;
    const dur = Number(runDurMin) || 0;
    const runObj: RunEntry | undefined =
      includeRun && dist > 0 && dur > 0
        ? {
            id: makeId('run'),
            runType,
            distanceKm: dist,
            durationMin: dur,
            paceSecPerKm: Math.round((dur * 60) / dist),
            location: 'Park / Gym',
          }
        : undefined;

    await addWorkout({
      date: sessionDate || todayISO(),
      title: activeTitle || 'Hybrid Session',
      blockNumber: selectedBlockNum,
      exercises: exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s, completed: true })),
      })),
      run: runObj,
      ankleMobilityDone: ankleDone,
      neckStatus,
      source: 'manual',
    });

    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
    setExercises([]);
    setActiveTitle('');
    setIncludeRun(false);
    setSubTab('history');
  };

  return (
    <div className="space-y-3.5">
      {/* Clean 3-Way Segmented Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-[#10131a] p-1">
        {(
          [
            ['plan', 'Plan'],
            ['log', `Log${exercises.length ? ` (${exercises.length})` : ''}`],
            ['history', 'History'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              subTab === id ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* PLAN TAB */}
      {subTab === 'plan' && (
        <div className="space-y-3">
          {/* Block Selector (Horizontal Scroll) */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {effectivePlan.map((b) => {
              const selected = b.blockNumber === selectedBlockNum;
              return (
                <button
                  key={b.blockNumber}
                  onClick={() => setSelectedBlockNum(b.blockNumber)}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-800 bg-[#10131a] text-zinc-400'
                  }`}
                >
                  B{b.blockNumber} · W{b.weekNumbers[0]}-{b.weekNumbers[1]}
                </button>
              );
            })}
          </div>

          {/* Week Toggle + Big-3 Targets + AI Button */}
          <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {([0, 1] as const).map((idx) => (
                  <button
                    key={idx}
                    onClick={() => setWeekOffset(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      weekOffset === idx
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    W{activeBlock.weekNumbers[idx]}
                  </button>
                ))}
                <label className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={includeWarmups}
                    onChange={(e) => setIncludeWarmups(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  Warm-ups
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleAnalyzeWithGemini}
                  disabled={analyzing}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 active:bg-emerald-500/25 disabled:opacity-50"
                >
                  {analyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  AI Adapt
                </button>
                {hasBlockOverrides && (
                  <button
                    onClick={() => resetBlockOverrides(selectedBlockNum)}
                    className="rounded-lg bg-zinc-900 p-1.5 text-zinc-400"
                    title="Reset AI overrides"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="font-mono-num grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-zinc-900/80 py-2">
                <div className="text-[10px] text-zinc-500">Deadlift</div>
                <div className="font-bold text-emerald-300">
                  {activeBlock.big3Targets.deadlift[weekOffset]} kg
                </div>
              </div>
              <div className="rounded-xl bg-zinc-900/80 py-2">
                <div className="text-[10px] text-zinc-500">Squat</div>
                <div className="font-bold text-cyan-300">
                  {activeBlock.big3Targets.squat[weekOffset]} kg
                </div>
              </div>
              <div className="rounded-xl bg-zinc-900/80 py-2">
                <div className="text-[10px] text-zinc-500">Bench</div>
                <div className="font-bold text-violet-300">
                  {activeBlock.big3Targets.bench[weekOffset]} kg
                </div>
              </div>
            </div>

            {selectedBlockNum !== profile.currentBlock && (
              <button
                onClick={() => updateProfile({ currentBlock: selectedBlockNum })}
                className="w-full rounded-lg border border-zinc-800 py-1.5 text-[11px] font-semibold text-zinc-300"
              >
                Set Block {selectedBlockNum} as Active Block
              </button>
            )}
          </div>

          {aiError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {aiError}
            </div>
          )}

          {draftReview && draftReview.targetBlockNumber === selectedBlockNum && (
            <div className="rounded-2xl border border-emerald-500/30 bg-[#10161c] p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{draftReview.headline}</span>
                {draftReview.applied ? (
                  <span className="text-[11px] font-semibold text-emerald-300">Applied</span>
                ) : (
                  <button
                    onClick={handleApplyAiReview}
                    className="rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-bold text-zinc-950"
                  >
                    Apply
                  </button>
                )}
              </div>
              <p className="text-zinc-300">{draftReview.projectedOutcome}</p>
              {draftReview.exerciseAdjustments.map((adj, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-zinc-900/80 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate text-zinc-200">
                    {adj.dayName} · {adj.exerciseName}
                  </span>
                  <span className="font-mono-num shrink-0 text-emerald-300">
                    {adj.newWeek1Kg}/{adj.newWeek2Kg} kg
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Day Selector Strip (Mon-Sun) */}
          <div className="grid grid-cols-7 gap-1">
            {activeBlock.days.map((d, idx) => (
              <button
                key={d.dayName}
                onClick={() => setSelectedDayIdx(idx)}
                className={`rounded-xl py-2 text-center text-xs font-bold transition ${
                  selectedDayIdx === idx
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'border border-zinc-800 bg-[#10131a] text-zinc-400'
                }`}
              >
                {d.dayName}
              </button>
            ))}
          </div>

          {/* Single Selected Day Card */}
          <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">{selectedDay.title}</h2>
              <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-400">
                W{activeWeekNumber}
              </span>
            </div>

            {selectedDay.runPrescription && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <Footprints className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {selectedDay.runPrescription.distanceKm} km · {selectedDay.runPrescription.targetPace}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              {selectedDay.exercises.map((e) => (
                <div
                  key={e.name}
                  className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900/70 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                      <span className="truncate">{e.name}</span>
                      {e.aiAdapted && (
                        <span className="rounded bg-cyan-500/20 px-1 text-[9px] font-bold text-cyan-300">
                          AI
                        </span>
                      )}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-emerald-300">
                      {formatExercisePrescription(e, weekOffset)}
                    </div>
                  </div>
                  <span className="font-mono-num shrink-0 rounded bg-zinc-800 px-2 py-1 text-[10px] text-zinc-300">
                    {getRecommendedRest(e).restLabel}
                  </span>
                </div>
              ))}
              {selectedDay.exercises.length === 0 && (
                <div className="rounded-xl bg-zinc-900/60 p-3 text-xs text-zinc-400">
                  Run / Recovery day.
                </div>
              )}
            </div>

            <button
              onClick={() => loadDayIntoLogger(selectedDay)}
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 active:bg-emerald-400"
            >
              Start W{activeWeekNumber} {selectedDay.dayName} Session
            </button>
          </div>
        </div>
      )}

      {/* LOG TAB */}
      {subTab === 'log' && (
        <div className="space-y-3">
          {/* Compact Rest Timer Bar */}
          <div className="sticky top-12 z-20 flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#10131a]/95 px-3.5 py-2.5 backdrop-blur">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span className="font-mono-num text-base font-bold text-emerald-300">
                {Math.floor(restSeconds / 60)}:{String(restSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <div className="flex gap-1">
              {[60, 90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  onClick={() => setRestSeconds(sec)}
                  className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 active:bg-emerald-500 active:text-zinc-950"
                >
                  {sec >= 120 ? `${sec / 60}m` : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          {/* Session Info & Date */}
          <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-2.5">
            <input
              type="text"
              value={activeTitle}
              onChange={(e) => setActiveTitle(e.target.value)}
              placeholder="Session name..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white placeholder-zinc-500"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="font-mono-num flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setSessionDate(todayISO())}
                className="rounded-lg bg-zinc-800 px-2.5 py-2 text-xs font-semibold text-zinc-200"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSessionDate(daysAgoISO(1))}
                className="rounded-lg bg-zinc-800 px-2.5 py-2 text-xs font-semibold text-zinc-200"
              >
                Yest
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAnkleDone((v) => !v)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                  ankleDone
                    ? 'border-cyan-500 bg-cyan-500/20 text-cyan-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                <ShieldCheck className="h-4 w-4" /> Ankle Warmup
              </button>
              <select
                value={neckStatus}
                onChange={(e) => setNeckStatus(e.target.value as 'good' | 'tight' | 'caution')}
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200"
              >
                <option value="good">Neck: Good</option>
                <option value="tight">Neck: Tight</option>
                <option value="caution">Neck: Caution</option>
              </select>
            </div>
          </div>

          {/* Exercise Cards */}
          {exercises.map((ex) => {
            const best1RM = Math.max(0, ...ex.sets.map((s) => estimate1RM(s.weightKg, s.reps)));
            return (
              <div
                key={ex.id}
                className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{ex.name}</div>
                    <div className="font-mono-num flex items-center gap-2 text-[11px] text-zinc-400">
                      <span className="text-amber-300">
                        Rest {ex.restLabel || getRecommendedRest(ex).restLabel}
                      </span>
                      {best1RM > 0 && <span>· 1RM {best1RM}kg</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => removeExercise(ex.id)}
                    className="p-1.5 text-zinc-500 active:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {ex.sets.map((s, idx) => {
                    const tag =
                      s.setType === 'warmup'
                        ? { t: 'WU', c: 'bg-zinc-800 text-zinc-400' }
                        : s.setType === 'top'
                        ? { t: 'TOP', c: 'bg-emerald-500/20 text-emerald-300' }
                        : s.setType === 'backoff'
                        ? { t: 'BO', c: 'bg-cyan-500/15 text-cyan-300' }
                        : { t: `#${idx + 1}`, c: 'bg-zinc-800 text-zinc-300' };

                    return (
                      <div
                        key={s.id}
                        className={`grid grid-cols-12 items-center gap-1.5 rounded-xl p-1.5 ${
                          s.completed ? 'bg-emerald-500/10' : 'bg-zinc-900/70'
                        }`}
                      >
                        <span className="col-span-2 flex justify-center">
                          <span className={`font-mono-num rounded px-1.5 py-1 text-[10px] font-bold ${tag.c}`}>
                            {tag.t}
                          </span>
                        </span>
                        <div className="col-span-4 flex items-center gap-1">
                          <input
                            type="number"
                            step="2.5"
                            value={s.weightKg}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, { weightKg: Number(e.target.value) })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-sm text-white"
                          />
                          <span className="text-[10px] text-zinc-500">kg</span>
                        </div>
                        <div className="col-span-3 flex items-center gap-1">
                          <input
                            type="number"
                            value={s.reps}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, { reps: Number(e.target.value) })
                            }
                            className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-sm text-white"
                          />
                        </div>
                        <div className="col-span-3 flex justify-end">
                          <button
                            type="button"
                            onClick={() => updateSet(ex.id, s.id, { completed: !s.completed })}
                            className={`flex h-9 w-full items-center justify-center rounded-lg font-bold ${
                              s.completed
                                ? 'bg-emerald-500 text-zinc-950'
                                : 'border border-zinc-700 bg-zinc-950 text-zinc-300'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => addSetToExercise(ex.id)}
                  className="text-xs font-semibold text-emerald-400"
                >
                  + Add Set
                </button>
              </div>
            );
          })}

          {/* Add Exercise */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newExerciseName}
              onChange={(e) => setNewExerciseName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCustomExercise()}
              placeholder="Add exercise..."
              className="flex-1 rounded-xl border border-zinc-800 bg-[#10131a] px-3 py-2.5 text-sm text-white placeholder-zinc-500"
            />
            <button
              type="button"
              onClick={addCustomExercise}
              className="flex items-center gap-1 rounded-xl bg-zinc-800 px-3.5 py-2.5 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>

          {/* Optional Run */}
          <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5">
            <label className="flex items-center justify-between text-xs font-bold text-amber-300">
              <span className="flex items-center gap-2">
                <Footprints className="h-4 w-4" /> Log Run
              </span>
              <input
                type="checkbox"
                checked={includeRun}
                onChange={(e) => setIncludeRun(e.target.checked)}
                className="h-4 w-4 accent-amber-400"
              />
            </label>
            {includeRun && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-500">km</label>
                  <input
                    type="number"
                    step="0.1"
                    value={runDistKm}
                    onChange={(e) => setRunDistKm(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-500">min</label>
                  <input
                    type="number"
                    step="0.5"
                    value={runDurMin}
                    onChange={(e) => setRunDurMin(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-sm text-white"
                  />
                </div>
                <div className="flex flex-col justify-end rounded-lg bg-amber-500/10 py-2 text-center">
                  <span className="text-[10px] text-amber-300/80">Pace</span>
                  <span className="font-mono-num text-xs font-bold text-amber-300">
                    {Number(runDistKm) > 0
                      ? formatPace((Number(runDurMin) * 60) / Number(runDistKm))
                      : '--:--'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={exercises.length === 0 && !includeRun}
            onClick={handleSaveWorkout}
            className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-zinc-950 disabled:opacity-40"
          >
            Save Workout
          </button>
        </div>
      )}

      {/* HISTORY TAB */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {savedBanner && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Workout saved!
            </div>
          )}

          <div className="space-y-2">
            {[...workouts]
              .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
              .slice(0, 12)
              .map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-white">{w.title}</div>
                      <div className="text-[11px] text-zinc-500">{formatShortDate(w.date)}</div>
                    </div>
                    <button
                      onClick={() => deleteWorkout(w.id)}
                      className="p-1.5 text-zinc-600 active:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px] text-zinc-400">
                    {w.exercises.map((ex) => (
                      <div key={ex.id} className="truncate">
                        <span className="text-zinc-200">{ex.name}:</span>{' '}
                        {ex.sets
                          .map((s) => `${s.weightKg > 0 ? `${s.weightKg}×` : ''}${s.reps}`)
                          .join(', ')}
                      </div>
                    ))}
                    {w.run && (
                      <div className="text-amber-300">
                        Run: {w.run.distanceKm} km @ {formatPace(w.run.paceSecPerKm)}/km
                      </div>
                    )}
                  </div>
                </div>
              ))}
          </div>

          {/* Compact Prehab Checklist */}
          <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5">
            <div className="mb-2 text-xs font-bold text-cyan-300">Ankle &amp; Neck Prehab</div>
            <div className="space-y-1.5 text-[11px]">
              {LEFT_ANKLE_MOBILITY_PROTOCOL.map((p) => (
                <div key={p.name} className="flex items-center justify-between gap-2 text-zinc-300">
                  <span className="truncate">{p.name}</span>
                  <span className="font-mono-num shrink-0 text-cyan-300">{p.prescription.split(' ')[0]} {p.prescription.split(' ')[1]} {p.prescription.split(' ')[2]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
