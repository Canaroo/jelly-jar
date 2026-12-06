/**
 * The player's name on this device: one key, one format (a JSON string), for Settings, the score board
 * and friend rooms alike. Up to 1.19 the friend screen saved it as plain text and Settings as JSON, so
 * a name typed in one place came back wrong in the other ("Nicole" with quote marks, or no name at all).
 */
export const NAME_KEY = 'jellyjar.name';

/** Read either format: JSON (Settings) or plain text (the friend screen before 1.20). */
export function parseStoredName(raw: string | null): string {
  if (raw === null) return '';
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v === 'string') return v;
  } catch {
    /* plain text from an older version */
  }
  return raw;
}

export function readStoredName(): string {
  try {
    return parseStoredName(localStorage.getItem(NAME_KEY));
  } catch {
    return '';
  }
}

export function writeStoredName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, JSON.stringify(name));
  } catch {
    /* storage blocked */
  }
}
