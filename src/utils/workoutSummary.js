// Pure helpers for turning saved set rows into session and exercise totals.

// Rounds to 2 decimal places to hide floating-point noise
// (e.g. 180.3 instead of 180.29999999999998).
export function roundWeight(value) {
  return Math.round(value * 100) / 100;
}

// Formats a volume as a clean string with "kg".
export function formatVolume(value) {
  return `${roundWeight(value)} kg`;
}

// Groups saved sets by exercise and computes reps/volume totals.
export function buildWorkoutSummary(rows) {
  const groups = new Map();

  for (const row of rows) {
    if (!groups.has(row.exercise_id)) {
      groups.set(row.exercise_id, {
        exerciseId: row.exercise_id,
        name: row.exercise_name,
        isBodyweight: row.is_bodyweight === 1,
        sets: [],
      });
    }

    groups.get(row.exercise_id).sets.push(row);
  }

  const exercises = Array.from(groups.values()).map((group) => {
    const totalReps = group.sets.reduce((sum, row) => sum + row.reps, 0);
    const totalVolume = group.isBodyweight
      ? null
      : roundWeight(
          group.sets.reduce(
            (sum, row) => sum + (row.weight_kg ?? 0) * row.reps,
            0
          )
        );

    return {
      ...group,
      totalReps,
      totalVolume,
    };
  });

  const totalSets = rows.length;
  const hasWeighted = rows.some((row) => row.is_bodyweight !== 1);
  const hasBodyweight = rows.some((row) => row.is_bodyweight === 1);
  const totalVolume = roundWeight(
    rows.reduce(
      (sum, row) =>
        row.is_bodyweight === 1
          ? sum
          : sum + (row.weight_kg ?? 0) * row.reps,
      0
    )
  );
  const totalBodyweightReps = rows.reduce(
    (sum, row) => (row.is_bodyweight === 1 ? sum + row.reps : sum),
    0
  );

  return {
    exercises,
    totalSets,
    hasWeighted,
    hasBodyweight,
    totalVolume,
    totalBodyweightReps,
  };
}
