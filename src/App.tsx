import React, { useState } from 'react';
import { MyHybridProvider } from './context/MyHybridContext';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { CoachChatView } from './components/CoachChatView';
import { TrainingView } from './components/TrainingView';
import { DietView } from './components/DietView';
import { ProgressView } from './components/ProgressView';
import { SettingsModal } from './components/SettingsModal';
import { AppTab } from './types';

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoStartVoice, setAutoStartVoice] = useState(false);

  const handleQuickVoice = () => {
    setActiveTab('coach');
    setAutoStartVoice(true);
  };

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

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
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
