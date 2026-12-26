import * as SQLite from 'expo-sqlite';

// Cached promise so the database is opened only once.
let dbPromise = null;

function openDatabase() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('workoutlog.db').then(async (db) => {
      await db.execAsync('PRAGMA foreign_keys = ON;');
      return db;
    });
  }
  return dbPromise;
}

// Creates the tables (if needed) and adds the starter exercises.
export async function initDatabase() {
  const db = await openDatabase();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      finished_at INTEGER,
      rest_ends_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      is_bodyweight INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workout_id INTEGER NOT NULL,
      exercise_id INTEGER NOT NULL,
      set_order INTEGER NOT NULL,
      weight_kg REAL,
      reps INTEGER NOT NULL,
      completed_at INTEGER,
      FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
      FOREIGN KEY (exercise_id) REFERENCES exercises(id)
    );
  `);

  await db.execAsync(`
    INSERT OR IGNORE INTO exercises (name, is_bodyweight) VALUES
      ('Bench Press', 0),
      ('Squat', 0),
      ('Deadlift', 0),
      ('Overhead Press', 0),
      ('Barbell Row', 0),
      ('Bicep Curl', 0),
      ('Push-ups', 1),
      ('Pull-ups', 1),
      ('Bodyweight Squat', 1),
      ('Dips', 1);
  `);

  return db;
}

// Returns the shared database connection (opened on first use).
export function getDatabase() {
  return openDatabase();
}

// Returns all exercises sorted by name.
export async function getExercises() {
  const db = await getDatabase();
  return db.getAllAsync('SELECT * FROM exercises ORDER BY name ASC');
}

// Creates a new workout and returns its id.
export async function createWorkout(name) {
  const db = await getDatabase();
  const result = await db.runAsync(
    'INSERT INTO workouts (name, started_at) VALUES (?, ?)',
    [name, Date.now()]
  );
  return result.lastInsertRowId;
}

// Returns the most recent workout that has not been finished, or null.
export async function getUnfinishedWorkout() {
  const db = await getDatabase();
  return db.getFirstAsync(
    'SELECT * FROM workouts WHERE finished_at IS NULL ORDER BY started_at DESC LIMIT 1'
  );
}

// Returns one workout by id, or null if it does not exist.
export async function getWorkoutById(id) {
  const db = await getDatabase();
  return db.getFirstAsync('SELECT * FROM workouts WHERE id = ?', [id]);
}

// Marks a workout as finished now.
export async function finishWorkout(id) {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE workouts SET finished_at = ? WHERE id = ?',
    [Date.now(), id]
  );
}

// Deletes a workout (its sets are removed too, via ON DELETE CASCADE).
export async function deleteWorkout(id) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM workouts WHERE id = ?', [id]);
}

// Returns finished workouts, newest first.
export async function getCompletedWorkouts() {
  const db = await getDatabase();
  return db.getAllAsync(
    'SELECT * FROM workouts WHERE finished_at IS NOT NULL ORDER BY finished_at DESC'
  );
}

// Returns all saved sets for a workout, with exercise details attached.
export async function getSetsForWorkout(workoutId) {
  const db = await getDatabase();
  return db.getAllAsync(
    `SELECT ws.id, ws.workout_id, ws.exercise_id, ws.set_order, ws.weight_kg, ws.reps, ws.completed_at, e.name AS exercise_name, e.is_bodyweight
     FROM workout_sets ws
     JOIN exercises e ON e.id = ws.exercise_id
     WHERE ws.workout_id = ?
     ORDER BY ws.id ASC`,
    [workoutId]
  );
}

// Saves one completed set and returns its id.
export async function saveSet({
  workoutId,
  exerciseId,
  setOrder,
  weightKg,
  reps,
}) {
  const db = await getDatabase();
  const result = await db.runAsync(
    `INSERT INTO workout_sets (workout_id, exercise_id, set_order, weight_kg, reps, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [workoutId, exerciseId, setOrder, weightKg, reps, Date.now()]
  );
  return result.lastInsertRowId;
}

// Deletes one saved set.
export async function deleteSet(setId) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM workout_sets WHERE id = ?', [setId]);
}

// Sets or clears the rest timer end time for a workout.
export async function setWorkoutRestEnd(workoutId, restEndsAt) {
  const db = await getDatabase();
  await db.runAsync('UPDATE workouts SET rest_ends_at = ? WHERE id = ?', [
    restEndsAt,
    workoutId,
  ]);
}
