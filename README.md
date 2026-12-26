# WorkoutLog

WorkoutLog is an offline-first workout logger built with React Native and Expo, backed by on-device SQLite.
Start or resume a workout, log sets as you go, run a rest timer, and review weighted volume and bodyweight totals.

## Key Features

- **3-screen navigation:** History, Active Workout, and Workout Details navigated with a native stack.
- **Start / Resume unfinished workouts:** start a new workout or resume the single unfinished one; completed workouts appear in History.
- **Save-on-Done set logging with validation:** enter weight (kg) or bodyweight reps, validate on Done, and persist completed sets individually; unsaved drafts trigger a warning before finishing.
- **Rest timer:** 60s and 90s presets use timestamp-based countdown math, stay synced through `AppState`, and schedule an `expo-notifications` alert with an in-app vibration / "Rest done!" fallback.
- **Workout breakdowns:** summaries separate weighted volume (kg) from bodyweight total reps, both per exercise and for the whole session.
- **Cascading deletes:** deleting a workout removes its saved sets through SQLite foreign-key cascading, after confirmation.

## Tech Stack

Versions match `package.json` exactly.

| Package | Version |
| --- | --- |
| `expo` | `~58.1.5` |
| `expo-notifications` | `~58.1.12` |
| `expo-sqlite` | `~58.0.20` |
| `expo-status-bar` | `~58.0.6` |
| `react` | `19.3.0` |
| `react-native` | `0.88.2` |
| `@react-navigation/native` | `^7.5.5` |
| `@react-navigation/native-stack` | `^7.22.0` |
| `react-native-safe-area-context` | `~5.11.1` |
| `react-native-screens` | `~4.31.0` |
| `@expo/ngrok` (dev) | `^4.1.3` |

Language: JavaScript (no TypeScript).

## Project Structure

```text
App.js
src/
  db/
    database.js
  screens/
    HistoryScreen.js
    ActiveWorkoutScreen.js
    WorkoutDetailsScreen.js
  utils/
    format.js
    timerNotifications.js
    validation.js
    workoutSummary.js
```

- `App.js` — app startup gate (database init, notification setup) and the History / Active Workout / Workout Details stack.
- `src/db/database.js` — single SQLite connection, schema creation, seed exercises, and all workout/set queries.
- `src/screens/HistoryScreen.js` — Start / Resume workout action and completed workout list.
- `src/screens/ActiveWorkoutScreen.js` — exercise picker, set drafts and saved sets, rest timer, Finish / Discard controls.
- `src/screens/WorkoutDetailsScreen.js` — workout summary, exercise/set breakdown, and confirmed workout deletion.
- `src/utils/format.js` — date/time, duration, and timer text formatting.
- `src/utils/timerNotifications.js` — foreground notification handler, Android channel setup, schedule/cancel helpers.
- `src/utils/validation.js` — pure set input validation.
- `src/utils/workoutSummary.js` — pure grouping, volume, and rep-total helpers.

## Database Schema

Local SQLite database: `workoutlog.db` (ignored by Git via `*.db`).
`PRAGMA foreign_keys = ON;` is enabled on every database connection before tables are created.

| Table | Columns |
| --- | --- |
| `workouts` | `id` (PK, autoincrement), `name`, `started_at`, `finished_at` (nullable), `rest_ends_at` (nullable) |
| `exercises` | `id` (PK, autoincrement), `name` (unique), `is_bodyweight` (0 = weighted, 1 = bodyweight) |
| `workout_sets` | `id` (PK, autoincrement), `workout_id` (FK), `exercise_id` (FK), `set_order`, `weight_kg` (nullable), `reps`, `completed_at` (nullable) |

- `workout_sets.workout_id` references `workouts(id)` with `ON DELETE CASCADE`.
- `workout_sets.exercise_id` references `exercises(id)`.
- Timestamps are stored as `Date.now()` millisecond integers.
- Ten starter exercises are seeded with `INSERT OR IGNORE`: six weighted and four bodyweight.

## Key Engineering Notes

- **Single source of truth for History vs. active workouts:** one `workouts` table holds both states. `finished_at IS NULL` means the workout is in progress and eligible for Resume; a non-null `finished_at` means it is completed and appears in History. History and Active Workout read the same rows rather than duplicating state.
- **`Date.now()` timestamp timer math:** the rest timer stores an absolute `rest_ends_at` timestamp, not a decrementing counter. Remaining seconds are calculated from `Math.ceil((restEndsAt - Date.now()) / 1000)` on a 500 ms interval and recalculated on `AppState` changes, so backgrounding or pausing timers does not make the countdown drift.
- **Pure helpers:** `validation.js` and `workoutSummary.js` contain no React, React Native, or database imports. They are plain functions for set validation, `Map` grouping, `.reduce()` totals, and `roundWeight` floating-point cleanup, making them easy to reason about and test.
- **Android notification channel fallback inside Expo Go:** `timerNotifications.js` attempts to create the `rest-timer` channel with minimal options. If channel creation fails (for example, in an Expo Go Android binary), it logs a warning, leaves `channelReady` false, and omits `channelId` when scheduling so Android falls back to its default channel instead of dropping the alert; the app also vibrates when the rest finishes.

## Run Locally

```bash
git clone https://github.com/Lakshan-star-sudo/WorkoutLog.git
cd WorkoutLog
npm install
npx expo start
```

Scan the QR code with Expo Go, or press `a` in the Expo CLI terminal to launch on an Android emulator / connected device.

For mobile hotspots or strict firewalls where the default LAN connection cannot reach your device, use the ngrok tunnel (the project includes `@expo/ngrok`):

```bash
npx expo start --tunnel ngrok
```

## Known Limitation

Tested in Expo Go on Android. Custom notification channel creation (`rest-timer`) can fail inside some Expo Go binaries and fall back to the default notification channel; depending on OS notification permissions and the Expo Go build, the rest timer may rely on the in-app vibration / "Rest done!" alert instead of a system notification.
