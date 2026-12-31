import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  KeyRound,
  LogIn,
  LogOut,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useMyHybrid } from '../context/MyHybridContext';
import {
  clearFirebaseConfig,
  getAutoLogSetting,
  getFirebaseConfig,
  getGeminiApiKey,
  getGeminiModel,
  saveAutoLogSetting,
  saveFirebaseConfig,
  saveGeminiApiKey,
  saveGeminiModel,
} from '../services/configStorage';
import { signInAsGuest, signInWithGoogle, signOutFirebase } from '../services/firebase';
import { FirebaseWebConfig } from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPlanWizard?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  onOpenPlanWizard,
}) => {
  const {
    isFirebaseConfigured,
    user,
    syncMode,
    profile,
    resetCustomPlanToDefault,
    reloadFirebaseConnection,
  } = useMyHybrid();
  const existingFb = getFirebaseConfig();

  const [geminiKey, setGeminiKey] = useState(getGeminiApiKey());
  const [geminiModel, setGeminiModel] = useState(getGeminiModel());
  const [autoLog, setAutoLog] = useState(getAutoLogSetting());

  const [fbJsonPaste, setFbJsonPaste] = useState('');
  const [fbConfig, setFbConfig] = useState<FirebaseWebConfig>(
    existingFb || {
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    }
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleParseFirebaseSnippet = (raw: string) => {
    setFbJsonPaste(raw);
    try {
      const extract = (key: string) => {
        const match = raw.match(new RegExp(`${key}\\s*[:=]\\s*["'\`]([^"'\`]+)["'\`]`));
        return match ? match[1] : '';
      };
      const parsed: FirebaseWebConfig = {
        apiKey: extract('apiKey') || fbConfig.apiKey,
        authDomain: extract('authDomain') || fbConfig.authDomain,
        projectId: extract('projectId') || fbConfig.projectId,
        storageBucket: extract('storageBucket') || fbConfig.storageBucket,
        messagingSenderId: extract('messagingSenderId') || fbConfig.messagingSenderId,
        appId: extract('appId') || fbConfig.appId,
      };
      if (parsed.apiKey && parsed.projectId) {
        setFbConfig(parsed);
        setStatusMsg('Parsed Firebase config fields! Click Save & Connect below.');
        setErrorMsg(null);
      }
    } catch {
      // ignore partial paste
    }
  };

  const handleSaveAll = () => {
    saveGeminiApiKey(geminiKey);
    saveGeminiModel(geminiModel);
    saveAutoLogSetting(autoLog);

    if (fbConfig.apiKey && fbConfig.projectId && fbConfig.appId) {
      saveFirebaseConfig(fbConfig);
      reloadFirebaseConnection();
    }
    setStatusMsg('Saved! Gemini & Firebase settings updated.');
    setErrorMsg(null);
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (fbConfig.apiKey && fbConfig.projectId && fbConfig.appId) {
        saveFirebaseConfig(fbConfig);
        reloadFirebaseConnection();
      }
      await signInWithGoogle();
      setStatusMsg('Signed in with Google — syncing live with Firestore!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGuestSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (fbConfig.apiKey && fbConfig.projectId && fbConfig.appId) {
        saveFirebaseConfig(fbConfig);
        reloadFirebaseConnection();
      }
      await signInAsGuest();
      setStatusMsg('Signed in anonymously — syncing live with Firestore!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Anonymous sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    setStatusMsg('Signed out of Firebase.');
  };

  const handleResetFirebase = () => {
    clearFirebaseConfig();
    setFbConfig({
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    });
    setStatusMsg('Cleared stored Firebase config. Reload page to return to local mode.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-[#10131a] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Connections & AI Setup</h2>
            <p className="text-xs text-zinc-400">
              Connect your Google Gemini API key and Firebase Firestore project
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Plan Builder Wizard Section */}
        {onOpenPlanWizard && (
          <section className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Personalized Plan Builder Wizard
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Set injuries, RPE maxes, diet routine &amp; goals to generate an editable
                  multi-week plan. Keeps all your past logs intact.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {profile.customTrainingPlan && (
                  <button
                    type="button"
                    onClick={async () => {
                      await resetCustomPlanToDefault();
                      setStatusMsg('Reverted to default 12-week hybrid plan.');
                    }}
                    className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
                  >
                    Use Default Plan
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenPlanWizard}
                  className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  Open Plan Wizard
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Gemini Section */}
        <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Gemini LLM (Voice & Chat Logger)</h3>
            </div>
            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] text-zinc-300">
              {geminiKey ? 'Key Configured' : 'Needs API Key'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Gemini API Key (from aistudio.google.com/apikey)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Gemini Model</label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Fast + Audio)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Deep Coaching)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
              </div>

              <div className="flex items-end">
                <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200">
                  <span>Auto-save voice/chat logs</span>
                  <input
                    type="checkbox"
                    checked={autoLog}
                    onChange={(e) => setAutoLog(e.target.checked)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Firebase Section */}
        <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Firebase Cloud Sync (Firestore)</h3>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                syncMode === 'firebase'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {syncMode === 'firebase' ? 'Connected Live' : 'Local Storage Mode'}
            </span>
          </div>

          {user ? (
            <div className="mb-3 flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs text-emerald-200">
                <UserCheck className="h-4 w-4" />
                <span>
                  Signed in as <strong>{user.email || 'Anonymous Athlete'}</strong>
                </span>
              </div>
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          ) : (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                disabled={busy || (!isFirebaseConfigured && !fbConfig.apiKey)}
                onClick={handleGoogleSignIn}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-40"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign in with Google
              </button>
              <button
                disabled={busy || (!isFirebaseConfigured && !fbConfig.apiKey)}
                onClick={handleGuestSignIn}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
              >
                <Cloud className="h-3.5 w-3.5" /> Quick Guest Sync
              </button>
            </div>
          )}

          <div className="mb-3">
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Quick Paste: Firebase `firebaseConfig` snippet (optional)
            </label>
            <textarea
              rows={2}
              value={fbJsonPaste}
              onChange={(e) => handleParseFirebaseSnippet(e.target.value)}
              placeholder='Paste const firebaseConfig = { apiKey: "...", projectId: "...", ... } here to auto-fill'
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2 font-mono text-xs text-zinc-300 placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(
              [
                ['apiKey', 'API Key'],
                ['authDomain', 'Auth Domain'],
                ['projectId', 'Project ID'],
                ['storageBucket', 'Storage Bucket'],
                ['messagingSenderId', 'Messaging Sender ID'],
                ['appId', 'App ID'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="mb-0.5 block text-[11px] text-zinc-400">{label}</label>
                <input
                  type="text"
                  value={fbConfig[field]}
                  onChange={(e) => setFbConfig((prev) => ({ ...prev, [field]: e.target.value }))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            ))}
          </div>

          {existingFb && (
            <button
              onClick={handleResetFirebase}
              className="mt-3 text-[11px] text-zinc-500 underline hover:text-zinc-300"
            >
              Clear saved Firebase config
            </button>
          )}
        </section>

        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            Close
          </button>
          <button
            onClick={handleSaveAll}
            className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Save & Connect
          </button>
        </div>
      </div>
    </div>
  );
};
