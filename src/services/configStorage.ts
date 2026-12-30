import { FirebaseWebConfig } from '../types';

const LS_FIREBASE_KEY = 'myhybrid_firebase_config_v1';
const LS_GEMINI_KEY = 'myhybrid_gemini_api_key_v1';
const LS_GEMINI_MODEL_KEY = 'myhybrid_gemini_model_v1';
const LS_AUTO_LOG_KEY = 'myhybrid_auto_log_v1';

export function getFirebaseConfig(): FirebaseWebConfig | null {
  const envCfg: FirebaseWebConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  };

  if (envCfg.apiKey && envCfg.projectId && envCfg.appId) {
    return envCfg;
  }

  try {
    const raw = localStorage.getItem(LS_FIREBASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseWebConfig;
    if (parsed.apiKey && parsed.projectId && parsed.appId) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveFirebaseConfig(cfg: FirebaseWebConfig): void {
  localStorage.setItem(LS_FIREBASE_KEY, JSON.stringify(cfg));
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(LS_FIREBASE_KEY);
}

export function getGeminiApiKey(): string {
  return (
    import.meta.env.VITE_GEMINI_API_KEY ||
    localStorage.getItem(LS_GEMINI_KEY) ||
    ''
  ).trim();
}

export function saveGeminiApiKey(key: string): void {
  if (!key.trim()) {
    localStorage.removeItem(LS_GEMINI_KEY);
  } else {
    localStorage.setItem(LS_GEMINI_KEY, key.trim());
  }
}

export function getGeminiModel(): string {
  return (
    localStorage.getItem(LS_GEMINI_MODEL_KEY) ||
    import.meta.env.VITE_GEMINI_MODEL ||
    'gemini-2.5-flash'
  );
}

export function saveGeminiModel(model: string): void {
  localStorage.setItem(LS_GEMINI_MODEL_KEY, model.trim() || 'gemini-2.5-flash');
}

export function getAutoLogSetting(): boolean {
  const val = localStorage.getItem(LS_AUTO_LOG_KEY);
  return val === null ? true : val === 'true';
}

export function saveAutoLogSetting(enabled: boolean): void {
  localStorage.setItem(LS_AUTO_LOG_KEY, String(enabled));
}
