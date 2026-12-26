// Turns a timestamp (milliseconds) into a readable date and time.
export function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// Shows a workout duration in whole minutes, with "< 1 min" for very short ones.
export function formatDuration(startedAt, finishedAt) {
  const mins = Math.floor((finishedAt - startedAt) / 60000);
  return mins < 1 ? '< 1 min' : `${mins} min`;
}

// Formats whole seconds as M:SS (e.g. 90 -> "1:30", 5 -> "0:05").
export function formatTimer(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
