import React, { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMyHybrid } from '../context/MyHybridContext';
import { estimate1RM, formatPace, formatShortDate } from '../utils/format';

type ChartTab = 'strength' | 'pace' | 'body';

export const ProgressView: React.FC = () => {
  const { profile, workouts, metrics } = useMyHybrid();
  const [chartTab, setChartTab] = useState<ChartTab>('strength');

  const strengthPoints = [...workouts]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((w) => {
      let deadlift = 0;
      let squat = 0;
      let bench = 0;
      for (const ex of w.exercises) {
        const lower = ex.name.toLowerCase();
        const best1RM = Math.max(0, ...ex.sets.map((s) => estimate1RM(s.weightKg, s.reps)));
        if (lower.includes('deadlift') && !lower.includes('romanian') && !lower.includes('rdl')) {
          deadlift = Math.max(deadlift, best1RM);
        } else if (lower.includes('squat') && !lower.includes('split')) {
          squat = Math.max(squat, best1RM);
        } else if (lower.includes('bench') && !lower.includes('db')) {
          bench = Math.max(bench, best1RM);
        }
      }
      return {
        date: formatShortDate(w.date),
        deadlift: deadlift || undefined,
        squat: squat || undefined,
        bench: bench || undefined,
      };
    })
    .filter((p) => p.deadlift || p.squat || p.bench);

  const metricPoints = [...metrics]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((m) => ({
      date: formatShortDate(m.date),
      weightKg: m.weightKg,
      bodyFatPct: m.bodyFatPct,
      paceMin: m.runPaceSecPerKm ? Number((m.runPaceSecPerKm / 60).toFixed(2)) : undefined,
    }));

  const latestMetric = metrics[0];
  const benchmarks = [
    { label: 'Ankle Mobility', val: latestMetric?.ankleMobilityScore ? `${latestMetric.ankleMobilityScore} / 5` : '—' },
    { label: 'Neck Comfort', val: latestMetric?.neckComfortScore ? `${latestMetric.neckComfortScore} / 5` : '—' },
    { label: 'Pull-Ups', val: `${profile.currentStats.pullupsMax}` },
    { label: 'Push-Ups', val: `${profile.currentStats.pushupsMax}` },
    { label: 'Push-Up +20kg', val: `${profile.currentStats.weightedPushups20Kg}` },
    { label: 'Dips / +20kg', val: `${profile.currentStats.dipsMax} / ${profile.currentStats.weightedDips20Kg}` },
    { label: 'Monkey +60kg', val: `${profile.currentStats.monkeyBar60KgMeters}m` },
    { label: 'Leg Press', val: `${profile.currentStats.legPressKg} kg` },
  ];

  return (
    <div className="space-y-3.5">
      {/* Metric Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-[#10131a] p-1">
        {(
          [
            ['strength', 'Big 3'],
            ['pace', 'Run Pace'],
            ['body', 'Body'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setChartTab(id)}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              chartTab === id ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Single Clean Chart */}
      <section className="rounded-2xl border border-zinc-800 bg-[#10131a] p-4">
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-bold text-white">
            {chartTab === 'strength'
              ? 'Est. 1RM (kg)'
              : chartTab === 'pace'
              ? 'Pace (min/km)'
              : 'Weight & Body Fat'}
          </span>
          <span className="font-mono-num text-[11px] text-zinc-500">
            {chartTab === 'strength'
              ? 'Goal: 200 / 160 / 100'
              : chartTab === 'pace'
              ? `Now ${formatPace(profile.currentStats.runPaceSecPerKm)} → 4:30`
              : 'Goal: 67kg · 12.5%'}
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartTab === 'strength' ? (
              <LineChart data={strengthPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={10} />
                <YAxis stroke="#71717a" fontSize={10} width={32} domain={[60, 210]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090b10',
                    borderColor: '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="deadlift" name="DL" stroke="#34d399" strokeWidth={2} connectNulls />
                <Line type="monotone" dataKey="squat" name="SQ" stroke="#22d3ee" strokeWidth={2} connectNulls />
                <Line type="monotone" dataKey="bench" name="BP" stroke="#a78bfa" strokeWidth={2} connectNulls />
              </LineChart>
            ) : chartTab === 'pace' ? (
              <LineChart data={metricPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={10} />
                <YAxis stroke="#71717a" fontSize={10} width={32} domain={[4.2, 6.0]} reversed />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090b10',
                    borderColor: '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="paceMin" name="min/km" stroke="#fbbf24" strokeWidth={2} connectNulls />
              </LineChart>
            ) : (
              <LineChart data={metricPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={10} />
                <YAxis yAxisId="left" stroke="#22d3ee" fontSize={10} width={28} domain={[60, 70]} />
                <YAxis yAxisId="right" orientation="right" stroke="#fbbf24" fontSize={10} width={28} domain={[10, 20]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090b10',
                    borderColor: '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Line yAxisId="left" type="monotone" dataKey="weightKg" name="kg" stroke="#22d3ee" strokeWidth={2} connectNulls />
                <Line yAxisId="right" type="monotone" dataKey="bodyFatPct" name="BF%" stroke="#fbbf24" strokeWidth={2} connectNulls />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {/* Benchmarks Grid */}
      <section className="grid grid-cols-2 gap-2">
        {benchmarks.map((b) => (
          <div key={b.label} className="rounded-xl border border-zinc-800 bg-[#10131a] p-3">
            <div className="text-[11px] text-zinc-500">{b.label}</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-white">{b.val}</div>
          </div>
        ))}
      </section>
    </div>
  );
};
