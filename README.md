# ARISE — You know your potential.

A gamified fitness and career-growth app built around a "System" that sets your daily quests. Clear quests, earn XP, level up, climb ranks E → S.

## At a glance

- **What it is:** a cross-platform app (iPhone, Android and an installable web app) that turns training, nutrition and skill-building into RPG-style quests, with a plan that adapts to how each workout felt and how your weight is trending.
- **Built by:** me, solo — design, frontend, backend, deployment.
- **Frontend:** React Native with Expo and Expo Router, TypeScript, Reanimated, react-native-svg (all art drawn in code).
- **Backend:** a serverless Cloudflare Worker that hosts the web app, stores push subscriptions in KV, sends scheduled Web Push reminders, and proxies the Claude API for the in-app "System voice" (the API key stays server-side, with daily rate limits and an offline fallback).
- **Quality:** unit tests for the game rules and plan logic (Node test runner via `tsx`), run on every push in GitHub Actions; type checks and lint locally.

| Part | Where |
|---|---|
| Game rules (XP, ranks, calories) | `src/lib/game.ts` |
| Adaptive training plan | `src/lib/adaptive.ts`, `src/lib/quests.ts` |
| Push reminders and AI endpoint | `server/` |
| Tests | `tests/` |

## Details

## Run it on your iPhone (Expo Go)

1. Install **Expo Go** from the App Store on your iPhone.
2. On your Mac:
   ```bash
   cd arise
   npx expo start
   ```
3. Scan the QR code in the terminal with the iPhone **Camera** app → it opens in Expo Go.
   Your Mac and iPhone must be on the same Wi-Fi (or run `npx expo start --tunnel`).

Edits to the code reload live on your phone.

## Plans for anyone

On sign-up (and later in Edit profile) you choose a goal (build muscle, lose fat, recomp, get stronger),
a focus (V-taper, glutes & legs, both, or balanced), 3–6 training days and gym or home. The split follows
the days (full body, upper/lower, upper/lower + PPL, or PPL ×2), focus decides where the extra sets go,
and goal sets calories, protein, the weekly weight pace and extras like daily steps on a cut. Sex only
changes the calorie formula. Saves from before this keep the original 6-day PPL lean bulk.

## What's in v1

| Screen | What it does |
|---|---|
| **Onboarding** | Registers you (height in ft/in or cm, weight, age, gym/home) and calculates calories + protein |
| **Quest** | Today's quests from a 6-day Push/Pull/Legs split (side delts, lat width, glutes) + fuel quests. +50 XP bonus when all are cleared |
| **Skill Path** | INT stat for a full-stack Node/React developer: 10 skills ranked by hiring impact (DSA, TypeScript, system design, React/Next.js, Node, Postgres/Redis, AI/LLM, DevOps, testing, performance). Daily: 1 DSA set + 1 45-min focus block; Sunday: a 90-min milestone build |
| **Status** | Level, rank, streak and the STR / AGI / VIT / DIS attributes |
| **Body** | Weight log with a trend chart, daily fuel targets |
| **Penalty** | Miss a day → tomorrow adds a penalty quest (extra 500 kcal meal + 50 push-ups) |
| **Level up** | Full-screen System notice + haptic buzz |
| **Adaptive System** | Rate each workout (Easy / Just right / Too hard). Next time that workout adds load, adds a rep or holds. Two hard sessions in a row start a deload week; missing 2 training days eases you back in. Calories move ±150 kcal every 2 weeks if your weight trend leaves the 0.25–0.5%/week lean-bulk range (`src/lib/adaptive.ts`) |
| **Weekly weigh-in** | First open each week (from Monday) asks for your weight, then the System gives a verdict on your pace: praise, a warning, or a calorie change (`src/lib/checkin.ts`). The last verdict stays on the Body tab |
| **Reminders** | Workout, meal, sleep and weigh-in reminders at times you pick (local notifications, work in Expo Go). Body tab → Reminders |

Weekly split: Push A, Pull A, Legs A, Push B, Pull B, Legs B as a rolling queue, Monday to Saturday. Sunday is always rest. A missed day pushes that workout to the next training day.

Data is saved on the phone (AsyncStorage). No account or server needed yet.

## Look and feel

The "Abyss" theme: near-black with violet neon, engraved Cinzel display type, chamfered System frames with title plaques,
a turning rune circle as the hunter's emblem, glowing bars, an attribute radar and a streak calendar. All art is drawn in code
with `react-native-svg` (`src/components/ui.tsx`, `src/components/art.tsx`), so it renders the same on iPhone, Android and the web.
Motion uses Reanimated 4 CSS animations and respects Reduce Motion. UI sounds in `assets/sounds/` were synthesised for ARISE
(no third-party audio) and can be muted from the speaker icon on the Hunter tab. On a laptop the app is a centred 480pt column.

## Project layout

```
src/
  app/            routes (Expo Router): index = main shell, profile = edit modal
  screens/        Quest, Status, Body, Onboarding
  components/     System-window UI kit + LevelUp overlay
  lib/
    game.ts       levels, ranks, stats, calorie/protein math (pure functions)
    quests.ts     the daily quest generator / training program
    store.tsx     app state + on-device persistence
    theme.ts      colours, spacing, glow
```

## Reminders on the home-screen web app

The web app can't schedule notifications by itself, so `server/` holds a small Cloudflare Worker
(free plan) that stores the phone's push subscription and reminder times, and sends each one at the
right minute in the phone's time zone, including a daily 5:00 AM wake-up call.

- On iPhone, push needs iOS 16.4+ and ARISE opened from its Home Screen icon. Then open
  Status › Reminders › Turn on notifications.
- The VAPID private key is a Worker secret only. It is never committed.
- Push follows silent mode and Focus, so it is not an alarm. Pair the wake-up call with a Clock alarm.

Deploy (once): `cd server && npm install && npx wrangler login`, then
`npx wrangler kv namespace create SUBS` (put the id in `wrangler.toml`),
`npx wrangler secret put VAPID_PRIVATE_JWK` and `npm run deploy`. The app reads the Worker URL from `src/lib/server.ts`.

## The System's voice (Claude)

The same Worker has a `/ai` endpoint that asks Claude (Haiku by default, Sonnet optional in
Status › System Voice) to write the daily briefing and reword the weekly verdict from game facts only.
Numbers and calorie changes always come from the app. Limits: 6 calls per phone and 60 in total a day
(15 on Sonnet). Offline, on errors or with the switch off, the app uses its own lines. The key is a
Worker secret: `npx wrangler secret put ANTHROPIC_API_KEY`.

## Roadmap

- **v2 — AI System**: Supabase Edge Function holds the Claude API key and generates personalised quests,
  adjusts the program from your logs, and powers a coach chat. (The key must never be inside the app.)
- **Real alarms**: iOS AlarmKit (iOS 26+) can ring through silent mode and Focus, but needs a development build.
- **v3 — Apple Health**: auto-complete step/workout quests (needs a development build: Xcode or `eas build`).
- **v4 — iPhone extras**: home-screen widget, Live Activity on the Dynamic Island, progress photos, dungeons (multi-week programs with boss tests), classes.

## Checks

```bash
npx tsc --noEmit   # typecheck
npx expo lint      # lint
```

## License

Copyright © 2026 Pranavpradeep166. All rights reserved. The code is visible for reference only; please ask before reusing it.
