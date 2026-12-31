import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Trash2,
} from 'lucide-react';
import { useMyHybrid } from '../context/MyHybridContext';
import {
  LONDON_BUDGET_GROCERY_STAPLES,
  PlannedMeal,
  WEEKLY_SHOP_BUDGET_SUMMARY,
  getActiveDietPlan,
} from '../data/dietPlan';
import { MealCategory } from '../types';
import { clampPct, daysAgoISO, formatShortDate, todayISO } from '../utils/format';

type DietSubTab = 'plan' | 'log' | 'shop';

function shiftDateISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function getMondayIndex(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const jsDay = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

export const DietView: React.FC = () => {
  const { profile, meals, addMeal, deleteMeal } = useMyHybrid();
  const today = todayISO();

  const [subTab, setSubTab] = useState<DietSubTab>('plan');
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedDayIdx, setSelectedDayIdx] = useState(() => getMondayIndex(today));
  const [expandedMealId, setExpandedMealId] = useState<string | null>(null);

  // Custom meal state
  const [customName, setCustomName] = useState('');
  const [customCat, setCustomCat] = useState<MealCategory>('wrap');
  const [customCals, setCustomCals] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const [busyMealId, setBusyMealId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dayMeals = meals.filter((m) => m.date === selectedDate);
  const weeklyCurryCount = meals.filter(
    (m) => m.category === 'curry' && m.date >= daysAgoISO(7)
  ).length;

  const totals = dayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
      costGBP: acc.costGBP + (m.costGBP || 0),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, costGBP: 0 }
  );

  const activeDietPlan = getActiveDietPlan(profile);
  const activeDietDay = activeDietPlan[selectedDayIdx] || activeDietPlan[0];
  const plannedDayTotals = activeDietDay.meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      costGBP: acc.costGBP + m.costGBP,
    }),
    { calories: 0, proteinG: 0, costGBP: 0 }
  );

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    setSelectedDayIdx(getMondayIndex(nextDate));
  };

  const handleSelectWeekday = (idx: number) => {
    const currentIdx = getMondayIndex(selectedDate);
    const nextDate = shiftDateISO(selectedDate, idx - currentIdx);
    setSelectedDate(nextDate);
    setSelectedDayIdx(idx);
  };

  const getLoggedMeal = (planned: PlannedMeal) =>
    dayMeals.find((m) => m.name === planned.name);

  const handleTogglePlannedMeal = async (planned: PlannedMeal) => {
    if (busyMealId === planned.id) return;
    setBusyMealId(planned.id);
    setErrorMsg(null);
    try {
      const existing = getLoggedMeal(planned);
      if (existing) {
        await deleteMeal(existing.id);
        setToast(`Removed ${planned.name}`);
      } else {
        await addMeal({
          date: selectedDate,
          name: planned.name,
          category: planned.category,
          calories: planned.calories,
          proteinG: planned.proteinG,
          carbsG: planned.carbsG,
          fatG: planned.fatG,
          costGBP: planned.costGBP,
          source: 'manual',
        });
        setToast(`Logged ${planned.name} (+${planned.proteinG}g P)`);
      }
      setTimeout(() => setToast(null), 2000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not update meal log. Please try again.'
      );
    } finally {
      setBusyMealId(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || savingCustom) return;
    setSavingCustom(true);
    setErrorMsg(null);
    try {
      await addMeal({
        date: selectedDate,
        name: customName.trim(),
        category: customCat,
        calories: Number(customCals) || 400,
        proteinG: Number(customProtein) || 25,
        carbsG: Number(customCarbs) || 45,
        fatG: Number(customFat) || 12,
        source: 'manual',
      });
      setCustomName('');
      setCustomCals('');
      setCustomProtein('');
      setCustomCarbs('');
      setCustomFat('');
      setToast('Custom meal logged!');
      setTimeout(() => setToast(null), 2000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not log custom meal. Please try again.'
      );
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Date & Macro Summary */}
      <section className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-zinc-900 p-1">
            <button
              type="button"
              onClick={() => handleDateChange(shiftDateISO(selectedDate, -1))}
              className="rounded-lg p-1.5 text-zinc-400 active:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="font-mono-num bg-transparent px-1 text-xs font-semibold text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleDateChange(shiftDateISO(selectedDate, 1))}
              className="rounded-lg p-1.5 text-zinc-400 active:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="font-mono-num flex items-center gap-1.5 text-[11px]">
            <span className="rounded-lg bg-zinc-900 px-2 py-1 text-zinc-300">
              £{totals.costGBP.toFixed(2)}
            </span>
            <span className="rounded-lg bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">
              Curry {weeklyCurryCount}/1
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {[
            { label: 'kcal', val: totals.calories, target: profile.dailyMacroTargets.calories, bar: 'bg-white' },
            { label: 'Prot', val: totals.proteinG, target: profile.dailyMacroTargets.proteinG, bar: 'bg-emerald-400' },
            { label: 'Carb', val: totals.carbsG, target: profile.dailyMacroTargets.carbsG, bar: 'bg-cyan-400' },
            { label: 'Fat', val: totals.fatG, target: profile.dailyMacroTargets.fatG, bar: 'bg-amber-400' },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-zinc-900/80 p-2">
              <div className="text-[10px] text-zinc-500">{m.label}</div>
              <div className="font-mono-num text-sm font-bold text-white">{m.val}</div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full rounded-full ${m.bar}`}
                  style={{ width: `${clampPct((m.val / m.target) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {toast && (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{toast}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}
      </section>

      {/* 3-Way Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-[#10131a] p-1">
        {(
          [
            ['plan', 'Weekly Plan'],
            ['log', `Log (${dayMeals.length})`],
            ['shop', 'Shop List'],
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

      {/* WEEKLY PLAN TAB */}
      {subTab === 'plan' && (
        <div className="space-y-3">
          {/* Mon-Sun Day Picker */}
          <div className="grid grid-cols-7 gap-1">
            {activeDietPlan.map((d, idx) => (
              <button
                key={d.dayName}
                onClick={() => handleSelectWeekday(idx)}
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

          {/* Day Header + Totals */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#10131a] px-3.5 py-2.5 text-xs">
            <span className="font-bold text-white">
              {activeDietDay.dayName} · {activeDietDay.focusTag}
            </span>
            <span className="font-mono-num text-[11px] text-emerald-300">
              {plannedDayTotals.proteinG}g P · {plannedDayTotals.calories} kcal · £
              {plannedDayTotals.costGBP.toFixed(2)}
            </span>
          </div>

          {/* 4 Meals for Selected Day */}
          <div className="space-y-2">
            {activeDietDay.meals.map((meal) => {
              const logged = Boolean(getLoggedMeal(meal));
              const expanded = expandedMealId === meal.id;
              return (
                <div
                  key={meal.id}
                  className={`rounded-2xl border p-3.5 transition ${
                    logged
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-zinc-800 bg-[#10131a]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedMealId(expanded ? null : meal.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                        <span
                          className={
                            meal.slot === 'Pre-Workout'
                              ? 'text-amber-400'
                              : meal.slot === 'Post-Workout'
                              ? 'text-emerald-400'
                              : meal.slot === 'Snack'
                              ? 'text-cyan-400'
                              : 'text-zinc-500'
                          }
                        >
                          {meal.slot}
                        </span>
                        {expanded ? (
                          <ChevronUp className="h-3 w-3 text-zinc-500" />
                        ) : (
                          <ChevronDown className="h-3 w-3 text-zinc-500" />
                        )}
                      </div>
                      <div className="truncate text-sm font-semibold text-white">{meal.name}</div>
                      <div className="font-mono-num mt-0.5 text-[11px] text-zinc-400">
                        <span className="font-bold text-emerald-300">{meal.proteinG}g P</span> ·{' '}
                        {meal.calories} kcal · £{meal.costGBP.toFixed(2)}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={busyMealId === meal.id}
                      onClick={() => handleTogglePlannedMeal(meal)}
                      aria-label={logged ? `Unlog ${meal.name}` : `Log ${meal.name}`}
                      aria-pressed={logged}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold transition active:scale-95 disabled:opacity-50 ${
                        logged
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'border border-zinc-700 bg-zinc-900 text-zinc-200'
                      }`}
                    >
                      <Check className="h-5 w-5" />
                    </button>
                  </div>

                  {expanded && (
                    <div className="mt-2.5 border-t border-zinc-800/80 pt-2 text-xs text-zinc-400">
                      <span className="font-semibold text-zinc-300">Prep: </span>
                      {meal.prep}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY LOG + CUSTOM MEAL TAB */}
      {subTab === 'log' && (
        <div className="space-y-3">
          <div className="space-y-2">
            {dayMeals.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-[#10131a] p-5 text-center text-xs text-zinc-500">
                No meals logged for {selectedDate === today ? 'today' : formatShortDate(selectedDate)}.
              </div>
            ) : (
              dayMeals.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#10131a] px-3.5 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">{m.name}</div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-zinc-400">
                      {m.calories} kcal · <span className="text-emerald-300">{m.proteinG}g P</span> ·{' '}
                      {m.carbsG}C · {m.fatG}F
                    </div>
                  </div>
                  <button
                    onClick={() => deleteMeal(m.id)}
                    className="p-1.5 text-zinc-500 active:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="rounded-2xl border border-zinc-800 bg-[#10131a] p-3.5 space-y-2.5"
          >
            <div className="text-xs font-bold text-zinc-300">Add Custom Meal</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Meal name..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={customCat}
                onChange={(e) => setCustomCat(e.target.value as MealCategory)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-2 text-xs text-white"
              >
                <option value="wrap">Wrap</option>
                <option value="salad">Salad</option>
                <option value="curry">Curry</option>
                <option value="breakfast">Breakfast</option>
                <option value="shake">Shake</option>
                <option value="snack">Snack</option>
              </select>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <input
                type="number"
                value={customCals}
                onChange={(e) => setCustomCals(e.target.value)}
                placeholder="kcal"
                className="font-mono-num rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-xs text-white"
              />
              <input
                type="number"
                value={customProtein}
                onChange={(e) => setCustomProtein(e.target.value)}
                placeholder="P (g)"
                className="font-mono-num rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-xs text-white"
              />
              <input
                type="number"
                value={customCarbs}
                onChange={(e) => setCustomCarbs(e.target.value)}
                placeholder="C (g)"
                className="font-mono-num rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-xs text-white"
              />
              <input
                type="number"
                value={customFat}
                onChange={(e) => setCustomFat(e.target.value)}
                placeholder="F (g)"
                className="font-mono-num rounded-lg border border-zinc-800 bg-zinc-950 py-2 text-center text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={!customName.trim() || savingCustom}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-zinc-950 active:bg-emerald-400 disabled:opacity-40"
            >
              {savingCustom ? 'Logging...' : 'Log Custom Meal'}
            </button>
          </form>
        </div>
      )}

      {/* WEEKLY GROCERY SHOP LIST TAB */}
      {subTab === 'shop' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
            <div>
              <div className="font-bold text-white">{WEEKLY_SHOP_BUDGET_SUMMARY.storeLabel}</div>
              <div className="text-[11px] text-zinc-400">{WEEKLY_SHOP_BUDGET_SUMMARY.note}</div>
            </div>
            <span className="font-mono-num text-base font-extrabold text-emerald-300">
              ~£{WEEKLY_SHOP_BUDGET_SUMMARY.estimatedTotalGBP.toFixed(2)}
            </span>
          </div>
          <div className="space-y-1.5">
            {LONDON_BUDGET_GROCERY_STAPLES.map((s) => (
              <div
                key={s.item}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#10131a] px-3.5 py-2.5 text-xs"
              >
                <span className="truncate text-zinc-200">{s.item}</span>
                <span className="font-mono-num shrink-0 text-[11px] text-emerald-300">
                  {s.proteinPerPack} · {s.price}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
