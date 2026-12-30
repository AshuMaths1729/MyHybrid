# MyHybrid

A hybrid strength, running, and pure-vegetarian nutrition tracker powered by **Firebase Firestore** and **Google Gemini** (with voice + chat logging).

<img src="./IMG_6487.PNG" alt="MyHybrid Mobile App" width="320" />

## Features
- **Voice & Chat AI Coach (Gemini):** Speak or type naturally (*"Deadlift 4x5 at 165kg, ran 5k in 24:30, had a paneer wrap and 250g skyr"*) and Gemini extracts structured sets, reps, weights, run pace, vegetarian macros, and body stats directly into your tracker. Supports both live browser Speech-to-Text and direct audio upload to Gemini.
- **Bi-Weekly Progressive 12-Week Hybrid Plan:** Six 2-week blocks targeting 200 kg Deadlift, 160 kg Squat, 100 kg Bench Press, and 4:30/km running pace, with built-in **left ankle dorsiflexion mobility** protocols and **cervical kyphosis** shoulder-loading guardrails.
- **Pure Vegetarian (No-Egg, Dairy-Friendly) London Student Diet Tracker:** 1-tap wrap & salad presets, 1× weekly Paneer/Chole Curry tracker, daily macro bars, and Aldi/Lidl/Tesco protein staples.
- **Firebase Cloud Sync + Local Fallback:** Real-time Firestore sync under `users/{uid}/...` with Google Sign-In or Anonymous Guest auth, plus seamless local storage mode before connecting Firebase.

## Quick Start

1. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
2. Connect your **Gemini API Key** (from [Google AI Studio](https://aistudio.google.com/apikey)) and **Firebase Web Config**:
   - **Option A (In-App):** Click **Add Gemini Key / Setup Sync** in the top bar and paste your Gemini API key and Firebase `firebaseConfig` snippet.
   - **Option B (`.env.local`):** Copy `.env.example` to `.env.local` and fill in `VITE_GEMINI_API_KEY` and `VITE_FIREBASE_*`.

## Deploy to Firebase Hosting & Firestore
```bash
firebase login
firebase init   # or link your existing project with: firebase use <project-id>
npm run build
firebase deploy
```
