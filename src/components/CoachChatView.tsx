import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  CheckCircle2,
  Dumbbell,
  Footprints,
  Loader2,
  Mic,
  MicOff,
  Salad,
  Scale,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useMyHybrid } from '../context/MyHybridContext';
import { getAutoLogSetting, getGeminiApiKey } from '../services/configStorage';
import { sendMessageToGemini } from '../services/geminiService';
import { ChatMessage, ParsedLogPayload } from '../types';
import { formatPace, makeId, todayISO } from '../utils/format';

interface CoachChatViewProps {
  autoStartVoice?: boolean;
  onAutoStartConsumed?: () => void;
  onOpenSettings: () => void;
}

const QUICK_PROMPTS = [
  'Deadlift 4x5 @ 147.5kg',
  'Paneer wrap + 250g skyr',
  'Ran 5km in 24:30',
  'Weighed 64.5kg, BF 16.5%',
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const CoachChatView: React.FC<CoachChatViewProps> = ({
  autoStartVoice,
  onAutoStartConsumed,
  onOpenSettings,
}) => {
  const {
    profile,
    meals,
    workouts,
    metrics,
    chatMessages,
    addChatMessage,
    updateChatMessage,
    clearChat,
    commitParsedLog,
    deleteWorkout,
    deleteMeal,
  } = useMyHybrid();

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState<'speech' | 'audio'>(() =>
    getSpeechRecognitionCtor() ? 'speech' : 'audio'
  );
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const latestTranscriptRef = useRef('');

  const hasGeminiKey = Boolean(getGeminiApiKey());
  const todayMeals = meals.filter((m) => m.date === todayISO());

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [chatMessages, sending]);

  useEffect(() => {
    if (autoStartVoice) {
      onAutoStartConsumed?.();
      void startVoiceCapture();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartVoice]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleSend = async (
    overrideText?: string,
    opts?: { viaVoice?: boolean; audioBase64?: string; audioMimeType?: string }
  ) => {
    const textToSend = (overrideText ?? input).trim();
    if (!textToSend && !opts?.audioBase64) return;
    if (sending) return;

    setVoiceError(null);
    setInput('');
    setLiveTranscript('');

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: textToSend || '🎤 Voice note sent to Gemini...',
      createdAt: Date.now(),
      viaVoice: opts?.viaVoice,
    };
    await addChatMessage(userMsg);
    setSending(true);

    try {
      const result = await sendMessageToGemini({
        text: textToSend || undefined,
        audioBase64: opts?.audioBase64,
        audioMimeType: opts?.audioMimeType,
        profile,
        todayMeals,
        recentWorkouts: workouts,
        latestMetric: metrics[0],
        history: chatMessages,
      });

      const autoLog = getAutoLogSetting();
      let logStatus: ChatMessage['logStatus'] = undefined;
      let savedIds: ChatMessage['savedIds'] = undefined;

      if (result.parsedLog) {
        if (autoLog) {
          savedIds = await commitParsedLog(result.parsedLog, opts?.viaVoice ? 'voice' : 'chat');
          logStatus = 'saved';
        } else {
          logStatus = 'pending';
        }
      }

      const aiMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: result.reply,
        createdAt: Date.now(),
        parsedLog: result.parsedLog,
        logStatus,
        savedIds,
      };
      await addChatMessage(aiMsg);
    } catch (err) {
      const isMissingKey = err instanceof Error && err.message === 'MISSING_GEMINI_KEY';
      const aiMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        createdAt: Date.now(),
        content: isMissingKey
          ? 'Your Gemini API key is not set yet. Click "Setup Gemini Key" in the top bar (or below) and paste your key from Google AI Studio to enable AI voice & chat logging!'
          : `Gemini error: ${err instanceof Error ? err.message : 'Unable to reach Gemini API. Check your API key & network.'}`,
      };
      await addChatMessage(aiMsg);
    } finally {
      setSending(false);
    }
  };

  const startVoiceCapture = async () => {
    setVoiceError(null);

    if (voiceMode === 'speech') {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceMode('audio');
        await startAudioRecorder();
        return;
      }

      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-GB';
        latestTranscriptRef.current = '';

        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript;
          }
          latestTranscriptRef.current = combined.trim();
          setLiveTranscript(combined.trim());
        };

        rec.onerror = (e) => {
          if (e.error !== 'no-speech' && e.error !== 'aborted') {
            setVoiceError(`Mic error: ${e.error}. Try switching to Direct Audio mode.`);
          }
          setListening(false);
        };

        rec.onend = () => {
          setListening(false);
          const finalTxt = latestTranscriptRef.current.trim();
          if (finalTxt) {
            latestTranscriptRef.current = '';
            void handleSend(finalTxt, { viaVoice: true });
          }
        };

        recognitionRef.current = rec;
        rec.start();
        setListening(true);
      } catch {
        setVoiceError('Could not start speech recognition. Switching to Direct Audio.');
        setVoiceMode('audio');
      }
    } else {
      await startAudioRecorder();
    }
  };

  const startAudioRecorder = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 1000) return;

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            void handleSend(undefined, {
              viaVoice: true,
              audioBase64: base64,
              audioMimeType: mimeType,
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
    } catch {
      setVoiceError('Microphone permission denied. Please allow mic access in browser settings.');
      setListening(false);
    }
  };

  const stopVoiceCapture = () => {
    if (voiceMode === 'speech' && recognitionRef.current) {
      recognitionRef.current.stop();
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setListening(false);
    }
  };

  const handleConfirmCard = async (msg: ChatMessage) => {
    if (!msg.parsedLog) return;
    const savedIds = await commitParsedLog(msg.parsedLog, 'chat');
    await updateChatMessage(msg.id, { logStatus: 'saved', savedIds });
  };

  const handleUndoCard = async (msg: ChatMessage) => {
    if (msg.savedIds?.workoutIds) {
      for (const id of msg.savedIds.workoutIds) {
        await deleteWorkout(id);
      }
    }
    if (msg.savedIds?.mealIds) {
      for (const id of msg.savedIds.mealIds) {
        await deleteMeal(id);
      }
    }
    await updateChatMessage(msg.id, { logStatus: 'discarded', savedIds: undefined });
  };

  const renderParsedLogCard = (msg: ChatMessage, payload: ParsedLogPayload) => {
    const isSaved = msg.logStatus === 'saved';
    const isDiscarded = msg.logStatus === 'discarded';

    return (
      <div className="mt-3 rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-3 text-xs">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Extracted Log
          </span>
          {isSaved && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Saved to Tracker
            </span>
          )}
          {isDiscarded && (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
              Removed
            </span>
          )}
        </div>

        <div className="space-y-2">
          {payload.workouts?.map((w, idx) => (
            <div key={idx} className="rounded-lg bg-zinc-900/80 p-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-zinc-100">
                <Dumbbell className="h-3.5 w-3.5 text-emerald-400" />
                {w.title}
              </div>
              {w.exercises?.map((ex, i) => (
                <div key={i} className="ml-5 text-[11px] text-zinc-300">
                  <span className="font-medium text-white">{ex.name}:</span>{' '}
                  {ex.sets
                    .map((s) => `${s.weightKg > 0 ? `${s.weightKg}kg×` : ''}${s.reps}${s.rpe ? ` @${s.rpe}` : ''}`)
                    .join(', ')}
                </div>
              ))}
              {w.run && (
                <div className="ml-5 mt-1 flex items-center gap-1.5 text-[11px] text-amber-300">
                  <Footprints className="h-3 w-3" />
                  {w.run.distanceKm} km in {w.run.durationMin} min (
                  {formatPace(
                    w.run.paceSecPerKm ||
                      (w.run.distanceKm > 0 ? (w.run.durationMin * 60) / w.run.distanceKm : 0)
                  )}
                  /km)
                </div>
              )}
            </div>
          ))}

          {payload.meals?.map((m, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-lg bg-zinc-900/80 p-2.5">
              <div className="flex items-center gap-2">
                <Salad className="h-3.5 w-3.5 text-cyan-400" />
                <div>
                  <div className="font-semibold text-zinc-100">{m.name}</div>
                  <div className="text-[10px] uppercase tracking-wide text-zinc-500">{m.category}</div>
                </div>
              </div>
              <div className="font-mono-num text-right text-[11px] text-zinc-300">
                <div>{m.calories} kcal</div>
                <div className="text-emerald-300">
                  {m.proteinG}P • {m.carbsG}C • {m.fatG}F
                </div>
              </div>
            </div>
          ))}

          {payload.metrics && Object.keys(payload.metrics).length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-900/80 p-2.5 text-[11px] text-cyan-200">
              <Scale className="h-3.5 w-3.5 text-cyan-400" />
              {payload.metrics.weightKg && <span>Weight: {payload.metrics.weightKg} kg</span>}
              {payload.metrics.bodyFatPct && <span>BF: {payload.metrics.bodyFatPct}%</span>}
              {payload.metrics.ankleMobilityScore && (
                <span>Ankle: {payload.metrics.ankleMobilityScore}/5</span>
              )}
              {payload.metrics.neckComfortScore && (
                <span>Neck: {payload.metrics.neckComfortScore}/5</span>
              )}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-end gap-2">
          {msg.logStatus === 'pending' && (
            <>
              <button
                onClick={() => updateChatMessage(msg.id, { logStatus: 'discarded' })}
                className="flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-3 w-3" /> Discard
              </button>
              <button
                onClick={() => handleConfirmCard(msg)}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <Check className="h-3 w-3" /> Confirm & Save
              </button>
            </>
          )}
          {isSaved && (
            <button
              onClick={() => handleUndoCard(msg)}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-rose-300"
            >
              <Undo2 className="h-3 w-3" /> Undo
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-[calc(100dvh-9rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0e1118] md:h-[calc(100dvh-6.5rem)]">
      {/* Compact Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <span className="text-sm font-bold text-white">Voice &amp; Chat Coach</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setVoiceMode((m) => (m === 'speech' ? 'audio' : 'speech'))}
            className="flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300"
          >
            <AudioLines className="h-3.5 w-3.5 text-emerald-400" />
            {voiceMode === 'speech' ? 'Text' : 'Audio'}
          </button>
          <button
            onClick={clearChat}
            title="Clear chat"
            className="rounded-lg p-1.5 text-zinc-500 active:text-zinc-200"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Missing Gemini Key Banner */}
      {!hasGeminiKey && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span>Connect your Gemini API key from your Google account to activate AI voice &amp; chat logging.</span>
          <button
            onClick={onOpenSettings}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-zinc-950 hover:bg-amber-300"
          >
            <Settings className="h-3.5 w-3.5" /> Setup Key
          </button>
        </div>
      )}

      {/* Messages Stream */}
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed md:max-w-[75%] ${
                msg.role === 'user'
                  ? 'bg-emerald-500 text-zinc-950 font-medium'
                  : 'border border-zinc-800 bg-[#141822] text-zinc-100'
              }`}
            >
              {msg.viaVoice && msg.role === 'user' && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider opacity-75">
                  <Mic className="h-3 w-3" /> Voice Log
                </div>
              )}
              <div className="whitespace-pre-wrap">{msg.content}</div>
              {msg.parsedLog && renderParsedLogCard(msg, msg.parsedLog)}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl border border-zinc-800 bg-[#141822] px-4 py-3 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Gemini is parsing your log...
            </div>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-zinc-800/70 px-3 py-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => handleSend(prompt)}
            className="shrink-0 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 active:border-emerald-500"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Live Voice Banner */}
      {listening && (
        <div className="flex items-center justify-between gap-3 border-t border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-400" />
            <span>
              {voiceMode === 'speech'
                ? liveTranscript || 'Listening... speak your sets, run pace, or meal now'
                : 'Recording audio directly for Gemini... tap Stop when done'}
            </span>
          </div>
          <button
            onClick={stopVoiceCapture}
            className="rounded-lg bg-emerald-500 px-3 py-1 font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Done &amp; Send
          </button>
        </div>
      )}

      {voiceError && (
        <div className="border-t border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {voiceError}
        </div>
      )}

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="flex items-center gap-2 border-t border-zinc-800 bg-[#0b0e14] p-3"
      >
        <button
          type="button"
          onClick={listening ? stopVoiceCapture : startVoiceCapture}
          aria-label={listening ? 'Stop voice recording' : 'Start voice logging'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
            listening
              ? 'voice-recording-pulse bg-emerald-500 text-zinc-950'
              : 'border border-zinc-700 bg-zinc-900 text-emerald-400 hover:border-emerald-500/50 hover:bg-zinc-800'
          }`}
        >
          {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Speak or type workout / meal..."
          className="h-11 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-base text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none sm:text-sm"
        />

        <button
          type="submit"
          disabled={sending || (!input.trim() && !listening)}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};
