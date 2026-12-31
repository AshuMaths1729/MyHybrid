import React, { useState } from 'react';
import { Activity, Cloud, Loader2, LogIn, WifiOff } from 'lucide-react';
import { signInAsGuest, signInWithGoogle } from '../services/firebase';

interface AuthScreenProps {
  onContinueOffline: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onContinueOffline }) => {
  const [busy, setBusy] = useState<'google' | 'guest' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setBusy('google');
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    setBusy('guest');
    setError(null);
    try {
      await signInAsGuest();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest sign-in failed. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#090b10] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-zinc-100">
      <div className="w-full max-w-sm space-y-6 rounded-3xl border border-zinc-800 bg-[#10131a] p-6 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/20">
            <Activity className="h-7 w-7 stroke-[2.5]" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">MyHybrid</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Personalized hybrid strength, running &amp; nutrition tracking with offline-first sync.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGoogle}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-bold text-zinc-950 active:bg-zinc-200 disabled:opacity-50"
          >
            {busy === 'google' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign in with Google
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGuest}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-3 text-sm font-bold text-emerald-300 active:bg-emerald-500/20 disabled:opacity-50"
          >
            {busy === 'guest' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Cloud className="h-4 w-4" />
            )}
            Quick Guest Cloud Sync
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={onContinueOffline}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 py-2.5 text-xs font-semibold text-zinc-400 active:bg-zinc-800"
          >
            <WifiOff className="h-3.5 w-3.5" />
            Continue Offline (Local Only)
          </button>
        </div>

        <p className="text-center text-[11px] text-zinc-500">
          Your workouts, diet logs &amp; custom plans sync automatically when online.
        </p>
      </div>
    </div>
  );
};
