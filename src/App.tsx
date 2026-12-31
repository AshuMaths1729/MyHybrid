import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import { MyHybridProvider, useMyHybrid } from './context/MyHybridContext';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { CoachChatView } from './components/CoachChatView';
import { TrainingView } from './components/TrainingView';
import { DietView } from './components/DietView';
import { ProgressView } from './components/ProgressView';
import { SettingsModal } from './components/SettingsModal';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AppTab } from './types';

const LS_OFFLINE_BYPASS_KEY = 'myhybrid_offline_bypass_v1';

function AppShell() {
  const {
    isFirebaseConfigured,
    user,
    authLoading,
    profileReady,
    needsOnboarding,
    profile,
    applyCustomOnboardingPlan,
  } = useMyHybrid();

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [autoStartVoice, setAutoStartVoice] = useState(false);
  const [offlineBypass, setOfflineBypass] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_OFFLINE_BYPASS_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const handleContinueOffline = () => {
    try {
      localStorage.setItem(LS_OFFLINE_BYPASS_KEY, 'true');
    } catch {
      // ignore
    }
    setOfflineBypass(true);
  };

  const handleQuickVoice = () => {
    setActiveTab('coach');
    setAutoStartVoice(true);
  };

  // Wait for Firebase Auth / initial profile check before deciding route
  if (authLoading || (user && !profileReady)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#090b10] text-zinc-400">
        <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-emerald-500 text-zinc-950">
          <Activity className="h-6 w-6 stroke-[2.5]" />
        </div>
        <div className="text-xs font-medium">Loading MyHybrid...</div>
      </div>
    );
  }

  // Dedicated Login Screen when Firebase is configured and user is signed out
  if (isFirebaseConfigured && !user && !offlineBypass) {
    return <AuthScreen onContinueOffline={handleContinueOffline} />;
  }

  // End-to-End Plan Builder Wizard (for new accounts or when launched from Settings)
  if (needsOnboarding || wizardOpen) {
    return (
      <OnboardingWizard
        profile={profile}
        canCancel={wizardOpen && !needsOnboarding}
        onCancel={() => setWizardOpen(false)}
        onComplete={async (payload) => {
          await applyCustomOnboardingPlan(payload);
          setWizardOpen(false);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  return (
    <>
      <Layout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onQuickVoice={handleQuickVoice}
      >
        {activeTab === 'dashboard' && (
          <DashboardView onNavigate={setActiveTab} onQuickVoice={handleQuickVoice} />
        )}
        {activeTab === 'coach' && (
          <CoachChatView
            autoStartVoice={autoStartVoice}
            onAutoStartConsumed={() => setAutoStartVoice(false)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {activeTab === 'training' && <TrainingView />}
        {activeTab === 'diet' && <DietView />}
        {activeTab === 'progress' && <ProgressView />}
      </Layout>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenPlanWizard={() => {
          setSettingsOpen(false);
          setWizardOpen(true);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <MyHybridProvider>
      <AppShell />
    </MyHybridProvider>
  );
}
