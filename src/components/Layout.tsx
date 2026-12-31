import React from 'react';
import {
  Activity,
  CloudOff,
  Dumbbell,
  LayoutDashboard,
  MessageSquareText,
  Mic,
  RefreshCw,
  Salad,
  Settings,
  TrendingUp,
} from 'lucide-react';
import { AppTab } from '../types';
import { useMyHybrid } from '../context/MyHybridContext';
import { getActiveTrainingPlan } from '../data/trainingPlan';
import { getGeminiApiKey } from '../services/configStorage';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  onQuickVoice: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'training', label: 'Train', icon: Dumbbell },
  { id: 'coach', label: 'Coach', icon: MessageSquareText },
  { id: 'diet', label: 'Diet', icon: Salad },
  { id: 'progress', label: 'Stats', icon: TrendingUp },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onQuickVoice,
  children,
}) => {
  const { syncMode, profile, isOnline, hasPendingWrites } = useMyHybrid();
  const totalBlocks = getActiveTrainingPlan(profile).length;
  const hasGemini = Boolean(getGeminiApiKey());

  return (
    <div className="flex min-h-dvh bg-[#090b10] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-zinc-800/80 bg-[#0c0f16] p-3 md:flex">
        <div className="mb-5 flex items-center gap-2 px-2 py-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Activity className="h-4 w-4 stroke-[2.5]" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-white">MyHybrid</div>
            <div className="text-[11px] text-zinc-500">
              Block {profile.currentBlock}/{totalBlocks}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3 space-y-2 border-t border-zinc-800/80 pt-3">
          <button
            onClick={onQuickVoice}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            <Mic className="h-4 w-4" />
            Voice Log
          </button>

          <button
            onClick={onOpenSettings}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-zinc-300 hover:text-white"
          >
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  syncMode === 'firebase' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {syncMode === 'firebase' ? 'Synced' : 'Setup'}
            </span>
            <Settings className="h-3.5 w-3.5 text-zinc-500" />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Bar (auto-adjusts for iOS notch / Dynamic Island safe area) */}
        <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#090b10]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="flex h-12 items-center justify-between px-3.5 md:px-6">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950 md:hidden">
                <Activity className="h-4 w-4 stroke-[2.5]" />
              </div>
              <span className="text-sm font-bold tracking-tight text-white">
                {activeTab === 'dashboard'
                  ? 'MyHybrid'
                  : NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {!isOnline ? (
                <span
                  title="Offline — logs are saved locally and will sync when back online"
                  className="flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-300"
                >
                  <CloudOff className="h-3 w-3" />
                  Offline
                </span>
              ) : syncMode === 'firebase' && hasPendingWrites ? (
                <span
                  title="Syncing queued offline logs to Firebase"
                  className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-semibold text-cyan-300"
                >
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              ) : null}

              <button
                onClick={onOpenSettings}
                className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 active:bg-zinc-800"
              >
                <span
                  title={hasGemini ? 'Gemini Connected' : 'Gemini Key Needed'}
                  className={`h-2 w-2 rounded-full ${hasGemini ? 'bg-emerald-400' : 'bg-amber-400'}`}
                />
                <span
                  title={syncMode === 'firebase' ? 'Firebase Live' : 'Local Mode'}
                  className={`h-2 w-2 rounded-full ${
                    syncMode === 'firebase' ? 'bg-cyan-400' : 'bg-zinc-500'
                  }`}
                />
                <Settings className="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-3 pb-32 pt-3 md:px-6 md:pb-8 md:pt-5">
          {children}
        </main>
      </div>

      {/* Floating Voice Button (Mobile) */}
      {activeTab !== 'coach' && (
        <button
          onClick={onQuickVoice}
          aria-label="Voice Quick Log"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/25 active:scale-95 md:hidden"
        >
          <Mic className="h-5 w-5" />
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-zinc-800 bg-[#0c0f16]/95 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex min-w-[3.75rem] flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition ${
                active ? 'text-emerald-400' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
