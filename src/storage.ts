import { rhythm } from './pattern';

export interface Settings { muted: boolean; offsetMs: number }
export interface RecordScore { points: number; accuracy: number; maxCombo: number }

const settingsKey = 'stitch.settings.v1';
const recordKey = 'stitch.record.v1';

function read(key: string) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (value && typeof value === 'object') return value as Record<string, unknown>;
  } catch {
    // Private mode and damaged entries fall back to defaults.
  }
}

function write(key: string, value: Settings | RecordScore) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The current session can still finish and display its record.
  }
}

export function loadSettings(): Settings {
  const saved = read(settingsKey);
  const offset = typeof saved?.offsetMs === 'number' ? saved.offsetMs : 0;
  return { muted: saved?.muted === true, offsetMs: Math.max(-rhythm.offsetLimitMs, Math.min(rhythm.offsetLimitMs, offset)) };
}

export function saveSettings(settings: Settings) { write(settingsKey, settings); }

export function loadRecord(): RecordScore | undefined {
  const saved = read(recordKey);
  if (!saved || typeof saved.points !== 'number' || saved.points < 0 || saved.points > rhythm.maxScore ||
      typeof saved.accuracy !== 'number' || saved.accuracy < 0 || saved.accuracy > 1 ||
      typeof saved.maxCombo !== 'number' || saved.maxCombo < 0) return;
  return { points: saved.points, accuracy: saved.accuracy, maxCombo: saved.maxCombo };
}

export function saveRecord(record: RecordScore) { write(recordKey, record); }
