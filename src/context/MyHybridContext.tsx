import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  AiPlanReview,
  AthleteProfile,
  BodyMetricLog,
  ChatMessage,
  MealLog,
  ParsedLogPayload,
  PlanOverrides,
  WorkoutLog,
} from '../types';
import {
  DEFAULT_ATHLETE_PROFILE,
  SEED_MEALS,
  SEED_METRICS,
  SEED_WORKOUTS,
} from '../data/athleteDefaults';
import { initFirebaseIfConfigured } from '../services/firebase';
import { makeId, todayISO } from '../utils/format';

const LS_STATE_KEY = 'myhybrid_local_store_v1';

interface LocalStoreShape {
  profile: AthleteProfile;
  workouts: WorkoutLog[];
  meals: MealLog[];
  metrics: BodyMetricLog[];
  chatMessages: ChatMessage[];
}

function loadLocalStore(): LocalStoreShape {
  try {
    const raw = localStorage.getItem(LS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStoreShape>;
      return {
        profile: parsed.profile || DEFAULT_ATHLETE_PROFILE,
        workouts: parsed.workouts || SEED_WORKOUTS,
        meals: parsed.meals || SEED_MEALS,
        metrics: parsed.metrics || SEED_METRICS,
        chatMessages: parsed.chatMessages || getInitialWelcomeMessages(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    profile: DEFAULT_ATHLETE_PROFILE,
    workouts: SEED_WORKOUTS,
    meals: SEED_MEALS,
    metrics: SEED_METRICS,
    chatMessages: getInitialWelcomeMessages(),
  };
}

function getInitialWelcomeMessages(): ChatMessage[] {
  return [
    {
      id: 'welcome_1',
      role: 'assistant',
      createdAt: Date.now() - 1000,
      content:
        "Welcome to MyHybrid! Tap the mic or type naturally to log lifts, runs, or veg meals — e.g. \"Deadlift 3x5 at 165kg, ran 5k in 24:30, and had a paneer tikka wrap\". I'll auto-track your reps, macros, left ankle mobility, and cervical kyphosis guardrails.",
    },
  ];
}

interface MyHybridContextValue {
  isFirebaseConfigured: boolean;
  user: User | null;
  authLoading: boolean;
  syncMode: 'firebase' | 'local';
  profile: AthleteProfile;
  workouts: WorkoutLog[];
  meals: MealLog[];
  metrics: BodyMetricLog[];
  chatMessages: ChatMessage[];
  updateProfile: (patch: Partial<AthleteProfile>) => Promise<void>;
  addWorkout: (workout: Omit<WorkoutLog, 'id' | 'createdAt'>) => Promise<string>;
  deleteWorkout: (id: string) => Promise<void>;
  addMeal: (meal: Omit<MealLog, 'id' | 'createdAt'>) => Promise<string>;
  deleteMeal: (id: string) => Promise<void>;
  addMetric: (metric: Omit<BodyMetricLog, 'id' | 'createdAt'>) => Promise<string>;
  addChatMessage: (msg: ChatMessage) => Promise<void>;
  updateChatMessage: (id: string, patch: Partial<ChatMessage>) => Promise<void>;
  clearChat: () => Promise<void>;
  commitParsedLog: (
    payload: ParsedLogPayload,
    source: 'voice' | 'chat'
  ) => Promise<{ workoutIds: string[]; mealIds: string[]; metricId?: string }>;
  applyAiPlanReview: (review: AiPlanReview) => Promise<void>;
  resetBlockOverrides: (blockNumber: number) => Promise<void>;
  reloadFirebaseConnection: () => void;
}

const MyHybridContext = createContext<MyHybridContextValue | null>(null);

export const MyHybridProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [fbTick, setFbTick] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const initialLocal = useMemo(() => loadLocalStore(), []);
  const [profile, setProfile] = useState<AthleteProfile>(initialLocal.profile);
  const [workouts, setWorkouts] = useState<WorkoutLog[]>(initialLocal.workouts);
  const [meals, setMeals] = useState<MealLog[]>(initialLocal.meals);
  const [metrics, setMetrics] = useState<BodyMetricLog[]>(initialLocal.metrics);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialLocal.chatMessages);

  const fbHandles = useMemo(() => {
    void fbTick;
    return initFirebaseIfConfigured();
  }, [fbTick]);

  const isFirebaseConfigured = Boolean(fbHandles);
  const syncMode: 'firebase' | 'local' = isFirebaseConfigured && user ? 'firebase' : 'local';

  // Persist local store when running in local mode
  useEffect(() => {
    if (syncMode === 'local') {
      try {
        const data: LocalStoreShape = { profile, workouts, meals, metrics, chatMessages };
        localStorage.setItem(LS_STATE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota issues
      }
    }
  }, [syncMode, profile, workouts, meals, metrics, chatMessages]);

  // Listen to Firebase Auth
  useEffect(() => {
    if (!fbHandles) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    setAuthLoading(true);
    const unsub = onAuthStateChanged(fbHandles.auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [fbHandles]);

  // Real-time Firestore listeners when authenticated
  useEffect(() => {
    if (!fbHandles || !user) return;
    const { db } = fbHandles;
    const uid = user.uid;

    const unsubProfile = onSnapshot(doc(db, 'users', uid, 'meta', 'profile'), (snap) => {
      if (snap.exists()) {
        setProfile(snap.data() as AthleteProfile);
      } else {
        void setDoc(doc(db, 'users', uid, 'meta', 'profile'), DEFAULT_ATHLETE_PROFILE);
      }
    });

    const unsubWorkouts = onSnapshot(
      query(collection(db, 'users', uid, 'workouts'), orderBy('createdAt', 'desc')),
      (snap) => {
        setWorkouts(snap.docs.map((d) => d.data() as WorkoutLog));
      }
    );

    const unsubMeals = onSnapshot(
      query(collection(db, 'users', uid, 'meals'), orderBy('createdAt', 'desc')),
      (snap) => {
        setMeals(snap.docs.map((d) => d.data() as MealLog));
      }
    );

    const unsubMetrics = onSnapshot(
      query(collection(db, 'users', uid, 'metrics'), orderBy('createdAt', 'desc')),
      (snap) => {
        setMetrics(snap.docs.map((d) => d.data() as BodyMetricLog));
      }
    );

    const unsubChat = onSnapshot(
      query(collection(db, 'users', uid, 'chatMessages'), orderBy('createdAt', 'asc')),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage);
        setChatMessages(list.length > 0 ? list : getInitialWelcomeMessages());
      }
    );

    return () => {
      unsubProfile();
      unsubWorkouts();
      unsubMeals();
      unsubMetrics();
      unsubChat();
    };
  }, [fbHandles, user]);

  const updateProfile = async (patch: Partial<AthleteProfile>) => {
    const next: AthleteProfile = {
      ...profile,
      ...patch,
      currentStats: {
        ...profile.currentStats,
        ...(patch.currentStats || {}),
      },
      goals3Month: {
        ...profile.goals3Month,
        ...(patch.goals3Month || {}),
      },
      dailyMacroTargets: {
        ...profile.dailyMacroTargets,
        ...(patch.dailyMacroTargets || {}),
      },
    };
    setProfile(next);
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'meta', 'profile'), next, { merge: true });
    }
  };

  const addWorkout = async (workoutData: Omit<WorkoutLog, 'id' | 'createdAt'>): Promise<string> => {
    const id = makeId('wk');
    const entry: WorkoutLog = {
      ...workoutData,
      id,
      createdAt: Date.now(),
    };
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'workouts', id), entry);
    } else {
      setWorkouts((prev) => [entry, ...prev]);
    }

    // Auto-update currentStats if a new PR or faster pace was achieved
    const statPatch: Partial<AthleteProfile['currentStats']> = {};
    for (const ex of entry.exercises) {
      const lower = ex.name.toLowerCase();
      const maxWeight = Math.max(0, ...ex.sets.filter((s) => s.completed).map((s) => s.weightKg));
      if (lower.includes('deadlift') && !lower.includes('romanian') && !lower.includes('rdl') && maxWeight > profile.currentStats.deadliftKg) {
        statPatch.deadliftKg = maxWeight;
      } else if (lower.includes('squat') && !lower.includes('split') && maxWeight > profile.currentStats.squatKg) {
        statPatch.squatKg = maxWeight;
      } else if (lower.includes('bench') && maxWeight > profile.currentStats.benchKg) {
        statPatch.benchKg = maxWeight;
      }
    }
    if (entry.run && entry.run.paceSecPerKm > 150 && entry.run.paceSecPerKm < profile.currentStats.runPaceSecPerKm) {
      statPatch.runPaceSecPerKm = entry.run.paceSecPerKm;
    }
    if (Object.keys(statPatch).length > 0) {
      await updateProfile({ currentStats: { ...profile.currentStats, ...statPatch } });
    }

    return id;
  };

  const deleteWorkout = async (id: string) => {
    if (fbHandles && user) {
      await deleteDoc(doc(fbHandles.db, 'users', user.uid, 'workouts', id));
    } else {
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
    }
  };

  const addMeal = async (mealData: Omit<MealLog, 'id' | 'createdAt'>): Promise<string> => {
    const id = makeId('meal');
    const entry: MealLog = {
      ...mealData,
      id,
      createdAt: Date.now(),
    };
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'meals', id), entry);
    } else {
      setMeals((prev) => [entry, ...prev]);
    }
    return id;
  };

  const deleteMeal = async (id: string) => {
    if (fbHandles && user) {
      await deleteDoc(doc(fbHandles.db, 'users', user.uid, 'meals', id));
    } else {
      setMeals((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const addMetric = async (metricData: Omit<BodyMetricLog, 'id' | 'createdAt'>): Promise<string> => {
    const id = makeId('metric');
    const entry: BodyMetricLog = {
      ...metricData,
      id,
      createdAt: Date.now(),
    };
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'metrics', id), entry);
    } else {
      setMetrics((prev) => [entry, ...prev]);
    }

    const statPatch: Partial<AthleteProfile['currentStats']> = {};
    if (entry.weightKg) statPatch.weightKg = entry.weightKg;
    if (entry.bodyFatPct) statPatch.bodyFatPct = entry.bodyFatPct;
    if (entry.runPaceSecPerKm) statPatch.runPaceSecPerKm = entry.runPaceSecPerKm;
    if (Object.keys(statPatch).length > 0) {
      await updateProfile({ currentStats: { ...profile.currentStats, ...statPatch } });
    }

    return id;
  };

  const addChatMessage = async (msg: ChatMessage) => {
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'chatMessages', msg.id), msg);
    } else {
      setChatMessages((prev) => [...prev, msg]);
    }
  };

  const updateChatMessage = async (id: string, patch: Partial<ChatMessage>) => {
    if (fbHandles && user) {
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'chatMessages', id), patch, { merge: true });
    } else {
      setChatMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    }
  };

  const clearChat = async () => {
    const welcome = getInitialWelcomeMessages();
    if (fbHandles && user) {
      await Promise.all(
        chatMessages.map((m) => deleteDoc(doc(fbHandles.db, 'users', user.uid, 'chatMessages', m.id)))
      );
      await setDoc(doc(fbHandles.db, 'users', user.uid, 'chatMessages', welcome[0].id), welcome[0]);
    } else {
      setChatMessages(welcome);
    }
  };

  const commitParsedLog = async (payload: ParsedLogPayload, source: 'voice' | 'chat') => {
    const defaultDate = todayISO();
    const isValidIso = (d?: string) => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    const workoutIds: string[] = [];
    const mealIds: string[] = [];
    let metricId: string | undefined;

    if (payload.workouts) {
      for (const w of payload.workouts) {
        const id = await addWorkout({
          date: isValidIso(w.date) ? w.date! : defaultDate,
          title: w.title || 'Logged Session',
          blockNumber: profile.currentBlock,
          ankleMobilityDone: Boolean(w.ankleMobilityDone),
          neckStatus: w.neckStatus || 'good',
          notes: w.notes,
          source,
          exercises: (w.exercises || []).map((ex) => ({
            id: makeId('ex'),
            name: ex.name,
            category: ex.category || 'strength',
            sets: ex.sets.map((s) => ({
              id: makeId('set'),
              weightKg: Number(s.weightKg) || 0,
              reps: Number(s.reps) || 1,
              rpe: s.rpe,
              completed: true,
            })),
          })),
          run: w.run
            ? {
                id: makeId('run'),
                runType: w.run.runType || 'easy',
                distanceKm: Number(w.run.distanceKm) || 0,
                durationMin: Number(w.run.durationMin) || 0,
                paceSecPerKm:
                  w.run.paceSecPerKm ||
                  (w.run.distanceKm > 0
                    ? Math.round((w.run.durationMin * 60) / w.run.distanceKm)
                    : 0),
                location: w.run.location,
              }
            : undefined,
        });
        workoutIds.push(id);
      }
    }

    if (payload.meals) {
      for (const m of payload.meals) {
        const id = await addMeal({
          date: isValidIso(m.date) ? m.date! : defaultDate,
          name: m.name,
          category: m.category || 'wrap',
          calories: Math.round(Number(m.calories) || 0),
          proteinG: Math.round(Number(m.proteinG) || 0),
          carbsG: Math.round(Number(m.carbsG) || 0),
          fatG: Math.round(Number(m.fatG) || 0),
          costGBP: m.costGBP,
          notes: m.notes,
          source,
        });
        mealIds.push(id);
      }
    }

    if (payload.metrics && Object.keys(payload.metrics).length > 0) {
      metricId = await addMetric({
        date: isValidIso(payload.metrics.date) ? payload.metrics.date! : defaultDate,
        weightKg: payload.metrics.weightKg,
        bodyFatPct: payload.metrics.bodyFatPct,
        runPaceSecPerKm: payload.metrics.runPaceSecPerKm,
        ankleMobilityScore: payload.metrics.ankleMobilityScore,
        neckComfortScore: payload.metrics.neckComfortScore,
        notes: payload.metrics.notes,
      });
    }

    return { workoutIds, mealIds, metricId };
  };

  const applyAiPlanReview = async (review: AiPlanReview) => {
    const existing: PlanOverrides = profile.planOverrides || { exercises: {}, runs: {} };
    const nextExercises = { ...existing.exercises };
    const nextRuns = { ...existing.runs };

    for (const adj of review.exerciseAdjustments) {
      const key = `${adj.blockNumber}:${adj.dayName}:${adj.exerciseName}`;
      nextExercises[key] = {
        week1WeightKg: adj.newWeek1Kg,
        week2WeightKg: adj.newWeek2Kg,
        reason: adj.reason,
      };
    }

    for (const r of review.runAdjustments) {
      const key = `${r.blockNumber}:${r.dayName}`;
      nextRuns[key] = {
        summary: r.newSummary,
        targetPace: r.newTargetPace,
        distanceKm: r.newDistanceKm,
        reason: r.reason,
      };
    }

    await updateProfile({
      planOverrides: { exercises: nextExercises, runs: nextRuns },
      latestAiReview: { ...review, applied: true },
    });
  };

  const resetBlockOverrides = async (blockNumber: number) => {
    const existing = profile.planOverrides;
    if (!existing) return;
    const prefix = `${blockNumber}:`;
    const nextExercises = Object.fromEntries(
      Object.entries(existing.exercises || {}).filter(([k]) => !k.startsWith(prefix))
    );
    const nextRuns = Object.fromEntries(
      Object.entries(existing.runs || {}).filter(([k]) => !k.startsWith(prefix))
    );
    await updateProfile({
      planOverrides: { exercises: nextExercises, runs: nextRuns },
    });
  };

  const reloadFirebaseConnection = () => {
    setFbTick((t) => t + 1);
  };

  return (
    <MyHybridContext.Provider
      value={{
        isFirebaseConfigured,
        user,
        authLoading,
        syncMode,
        profile,
        workouts,
        meals,
        metrics,
        chatMessages,
        updateProfile,
        addWorkout,
        deleteWorkout,
        addMeal,
        deleteMeal,
        addMetric,
        addChatMessage,
        updateChatMessage,
        clearChat,
        commitParsedLog,
        applyAiPlanReview,
        resetBlockOverrides,
        reloadFirebaseConnection,
      }}
    >
      {children}
    </MyHybridContext.Provider>
  );
};

export function useMyHybrid(): MyHybridContextValue {
  const ctx = useContext(MyHybridContext);
  if (!ctx) throw new Error('useMyHybrid must be used inside MyHybridProvider');
  return ctx;
}
