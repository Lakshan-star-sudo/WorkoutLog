// Checks the weight and reps inputs before a set is saved.
// Returns { ok: true, weightKg, reps } or { ok: false, error }.
export function validateSetInput({ weightText, repsText, isBodyweight }) {
  const trimmedWeight = weightText.trim();
  const trimmedReps = repsText.trim();

  if (!/^\d+$/.test(trimmedReps) || Number(trimmedReps) < 1) {
    return {
      ok: false,
      error: 'Reps must be a whole number of 1 or more.',
    };
  }

  const reps = Number(trimmedReps);

  if (isBodyweight) {
    return { ok: true, weightKg: null, reps };
  }

  if (!/^\d+(\.\d+)?$/.test(trimmedWeight)) {
    return {
      ok: false,
      error: 'Weight must be a number like 60 or 62.5.',
    };
  }

  const weightKg = Number(trimmedWeight);

  return { ok: true, weightKg, reps };
}
