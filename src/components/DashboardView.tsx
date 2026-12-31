import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Dumbbell,
  Footprints,
  Mic,
  Plus,
  Salad,
} from 'lucide-react';
import { useMyHybrid } from '../context/MyHybridContext';
import {
  applyPlanOverrides,
  formatExerciseWeight,
  getActiveTrainingPlan,
  getRecommendedRest,
} from '../data/trainingPlan';
import { AppTab } from '../types';
import { clampPct, formatPace, todayISO } from '../utils/format';

interface DashboardViewProps {
  onNavigate: (tab: AppTab) => void;
  onQuickVoice: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate, onQuickVoice }) => {
  const { profile, meals, workouts, metrics, addMetric } = useMyHybrid();
  const today = todayISO();
  const [checkinDate, setCheckinDate] = useState(today);

  const metricForDate = metrics.find((m) => m.date === checkinDate);
  const latestMetric = metrics[0];
  const activeMetric = metricForDate || latestMetric;

  const [quickWeight, setQuickWeight] = useState(
    String(activeMetric?.weightKg ?? profile.currentStats.weightKg)
  );
  const [quickBF, setQuickBF] = useState(
    String(activeMetric?.bodyFatPct ?? profile.currentStats.bodyFatPct)
  );
  const [ankleScore, setAnkleScore] = useState(activeMetric?.ankleMobilityScore ?? 4);
  const [neckScore, setNeckScore] = useState(activeMetric?.neckComfortScore ?? 5);
  const [savedCheckin, setSavedCheckin] = useState(false);
  const [savingCheckin, setSavingCheckin] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  // Sync check-in inputs whenever the selected date or stored check-in data updates
  useEffect(() => {
    const src = metricForDate || latestMetric;
    setQuickWeight(String(src?.weightKg ?? profile.currentStats.weightKg));
    setQuickBF(String(src?.bodyFatPct ?? profile.currentStats.bodyFatPct));
    setAnkleScore(src?.ankleMobilityScore ?? 4);
    setNeckScore(src?.neckComfortScore ?? 5);
  }, [
    checkinDate,
    metricForDate?.id,
    metricForDate?.createdAt,
    latestMetric?.id,
    latestMetric?.createdAt,
    profile.currentStats.weightKg,
    profile.currentStats.bodyFatPct,
  ]);
  const todayMeals = meals.filter((m) => m.date === today);
  const todayCals = todayMeals.reduce((s, m) => s + m.calories, 0);
  const todayProtein = todayMeals.reduce((s, m) => s + m.proteinG, 0);
  const todayCarbs = todayMeals.reduce((s, m) => s + m.carbsG, 0);
  const todayFat = todayMeals.reduce((s, m) => s + m.fatG, 0);

  const effectivePlan = applyPlanOverrides(
    getActiveTrainingPlan(profile),
    profile.planOverrides
  );
  const totalWeeks =
    effectivePlan[effectivePlan.length - 1]?.weekNumbers[1] || effectivePlan.length * 2;
  const activeBlock =
    effectivePlan.find((b) => b.blockNumber === profile.currentBlock) || effectivePlan[0];
  const currentWeek = profile.currentWeek ?? activeBlock.weekNumbers[0];
  const activeWeekOffset: 0 | 1 = currentWeek === activeBlock.weekNumbers[1] ? 1 : 0;
  const completedWeeksCount = (profile.completedWeeks || []).length;
  const jsDay = new Date().getDay();
  const monIndex = jsDay === 0 ? 6 : jsDay - 1;
  const todaysPlan = activeBlock.days[monIndex] || activeBlock.days[0];
  const todayLoggedWorkout = workouts.find((w) => w.date === today);

  const goalCards = [
    {
      label: 'Deadlift',
      current: `${profile.currentStats.deadliftKg} kg`,
      goal: `${profile.goals3Month.deadliftKg}`,
      pct: clampPct(
        (profile.currentStats.deadliftKg / Math.max(1, profile.goals3Month.deadliftKg)) * 100
      ),
      bar: 'bg-emerald-400',
    },
    {
      label: 'Squat',
      current: `${profile.currentStats.squatKg} kg`,
      goal: `${profile.goals3Month.squatKg}`,
      pct: clampPct(
        (profile.currentStats.squatKg / Math.max(1, profile.goals3Month.squatKg)) * 100
      ),
      bar: 'bg-cyan-400',
    },
    {
      label: 'Bench',
      current: `${profile.currentStats.benchKg} kg`,
      goal: `${profile.goals3Month.benchKg}`,
      pct: clampPct(
        (profile.currentStats.benchKg / Math.max(1, profile.goals3Month.benchKg)) * 100
      ),
      bar: 'bg-violet-400',
    },
    {
      label: 'Run Pace',
      current: `${formatPace(profile.currentStats.runPaceSecPerKm)}`,
      goal: `${formatPace(profile.goals3Month.runPaceSecPerKm)}`,
      pct: clampPct(
        (profile.goals3Month.runPaceSecPerKm /
          Math.max(1, profile.currentStats.runPaceSecPerKm)) *
          100
      ),
      bar: 'bg-amber-400',
    },
  ];

  const handleSaveCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCheckin) return;
    setSavingCheckin(true);
    setCheckinError(null);
    try {
      await addMetric({
        date: checkinDate || today,
        weightKg: Number(quickWeight) || undefined,
        bodyFatPct: Number(quickBF) || undefined,
        ankleMobilityScore: ankleScore,
        neckComfortScore: neckScore,
      });
      setSavedCheckin(true);
      setTimeout(() => setSavedCheckin(false), 2000);
    } catch (err) {
      setCheckinError(
        err instanceof Error ? err.message : 'Could not save check-in. Please try again.'
      );
    } finally {
      setSavingCheckin(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Action Bar */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#10131a] p-3">
        <div>
          <div className="text-[11px] font-semibold text-emerald-400">
            Block {activeBlock.blockNumber} • Week {currentWeek}
            {completedWeeksCount > 0 ? ` • ${completedWeeksCount}/${totalWeeks} done` : ''}
          </div>
          <div className="text-sm font-bold text-white">
            {profile.currentStats.weightKg} kg • {profile.currentStats.bodyFatPct}% BF
          </div>
        </div>
        <button
          onClick={onQuickVoice}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-zinc-950 active:scale-95"
        >
          <Mic className="h-4 w-4" />
          Voice Log
        </button>
      </div>

      {/* 4 Compact Goal Tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        {goalCards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-zinc-800/90 bg-[#10131a] p-3.5"
          >
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>{card.label}</span>
              <span className="font-mono-num text-zinc-500">→ {card.goal}</span>
            </div>
            <div className="font-mono-num mt-1 text-lg font-bold text-white">
              {card.current}
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full ${card.bar}`}
                style={{ width: `${Math.max(8, card.pct)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Today's Workout */}
      <section className="rounded-2xl border border-zinc-800/90 bg-[#10131a] p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Dumbbell className="h-4 w-4 shrink-0 text-emerald-400" />
            <h2 className="truncate text-sm font-bold text-white">
              {todaysPlan.dayName}: {todaysPlan.title}
            </h2>
          </div>
          {todayLoggedWorkout && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Done
            </span>
          )}
        </div>

        {todaysPlan.runPrescription && (
          <div className="mb-2.5 flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <Footprints className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate">
              {todaysPlan.runPrescription.distanceKm} km • {todaysPlan.runPrescription.targetPace}
            </span>
          </div>
        )}

        <div className="space-y-1.5">
          {todaysPlan.exercises.slice(0, 4).map((ex) => (
            <div
              key={ex.name}
              className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900/70 px-3 py-2 text-xs"
            >
              <span className="truncate text-zinc-200">{ex.name}</span>
              <span className="font-mono-num shrink-0 text-[11px] text-emerald-300">
                {ex.sets}×{ex.reps} • {formatExerciseWeight(ex, activeWeekOffset)} · {getRecommendedRest(ex).restLabel}
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={() => onNavigate('training')}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-800 py-2.5 text-xs font-semibold text-white active:bg-zinc-700"
        >
          Open Workout Logger <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Today's Macros */}
      <section className="rounded-2xl border border-zinc-800/90 bg-[#10131a] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Salad className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Today&apos;s Diet</h2>
          </div>
          <span className="font-mono-num text-xs text-zinc-400">
            {todayCals} / {profile.dailyMacroTargets.calories} kcal
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Protein', val: todayProtein, target: profile.dailyMacroTargets.proteinG, bar: 'bg-emerald-400' },
            { label: 'Carbs', val: todayCarbs, target: profile.dailyMacroTargets.carbsG, bar: 'bg-cyan-400' },
            { label: 'Fat', val: todayFat, target: profile.dailyMacroTargets.fatG, bar: 'bg-amber-400' },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-zinc-900/70 p-2.5">
              <div className="text-[10px] text-zinc-400">{m.label}</div>
              <div className="font-mono-num text-sm font-bold text-white">
                {m.val}
                <span className="text-[10px] font-normal text-zinc-500">/{m.target}g</span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full rounded-full ${m.bar}`}
                  style={{ width: `${clampPct((m.val / m.target) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={() => onNavigate('diet')}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-800 py-2.5 text-xs font-semibold text-white active:bg-zinc-700"
        >
          <Plus className="h-3.5 w-3.5" /> Log Meal
        </button>
      </section>

      {/* Compact Check-In */}
      <form
        onSubmit={handleSaveCheckin}
        className="rounded-2xl border border-zinc-800/90 bg-[#10131a] p-4"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Body Check-In</h2>
            {activeMetric && (
              <div className="font-mono-num text-[10px] text-zinc-400">
                {metricForDate ? 'Logged' : `Latest (${activeMetric.date})`}: Ankle{' '}
                <span className="text-cyan-300">{activeMetric.ankleMobilityScore ?? '-'}/5</span> · Neck{' '}
                <span className="text-emerald-300">{activeMetric.neckComfortScore ?? '-'}/5</span>
              </div>
            )}
          </div>
          <input
            type="date"
            value={checkinDate}
            onChange={(e) => setCheckinDate(e.target.value)}
            className="font-mono-num rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300"
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="mb-1 block text-[10px] text-zinc-500">kg</label>
            <input
              type="number"
              step="0.1"
              value={quickWeight}
              onChange={(e) => setQuickWeight(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-2 text-center text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-zinc-500">BF%</label>
            <input
              type="number"
              step="0.1"
              value={quickBF}
              onChange={(e) => setQuickBF(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-2 text-center text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-zinc-500">Ankle /5</label>
            <select
              value={ankleScore}
              onChange={(e) => setAnkleScore(Number(e.target.value))}
              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-2 text-center text-sm text-cyan-300"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-zinc-500">Neck /5</label>
            <select
              value={neckScore}
              onChange={(e) => setNeckScore(Number(e.target.value))}
              className="font-mono-num w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-2 text-center text-sm text-emerald-300"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        {checkinError && (
          <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {checkinError}
          </div>
        )}

        <button
          type="submit"
          disabled={savingCheckin}
          className="mt-3 w-full rounded-xl bg-cyan-500 py-2.5 text-xs font-bold text-zinc-950 active:bg-cyan-400 disabled:opacity-50"
        >
          {savingCheckin ? 'Saving...' : savedCheckin ? 'Saved!' : 'Save Check-In'}
        </button>
      </form>
    </div>
  );
};
