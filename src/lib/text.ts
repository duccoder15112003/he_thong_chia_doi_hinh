/**
 * Removes unpaired UTF-16 surrogate code units (0xD800..0xDFFF) while keeping
 * all valid Unicode scalar values, including astral surrogate pairs (emojis).
 *
 * Uses ES string iteration rather than ES2024 `toWellFormed()` because
 * tsconfig targets ES2023 and stripping prevents injecting `\uFFFD` artifacts
 * or letting lone-surrogate-only strings pass `.min(1)` checks.
 */
export function stripLoneSurrogates(value: string): string {
  let result = '';
  for (const ch of value) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && (cp < 0xd800 || cp > 0xdfff)) {
      result += ch;
    }
  }
  return result;
}

/**
 * Counts Unicode code points (matching PostgreSQL `char_length` and Zod v4).
 */
export function countCodePoints(value: string): number {
  let count = 0;
  for (const _ch of value) {
    count += 1;
  }
  return count;
}

/**
 * Truncates `value` to at most `maxCodePoints` Unicode scalar values,
 * guaranteeing zero lone surrogates in the returned string.
 */
export function sliceCodePoints(value: string, maxCodePoints: number): string {
  if (!Number.isFinite(maxCodePoints) || maxCodePoints <= 0) {
    return '';
  }
  const limit = Math.floor(maxCodePoints);
  const clean = stripLoneSurrogates(value);
  let result = '';
  let count = 0;

  for (const ch of clean) {
    if (count >= limit) {
      break;
    }
    result += ch;
    count += 1;
  }

  return result;
}

/**
 * Formats an ISO timestamp as `HH:mm:ss` using `vi-VN` locale for live-region
 * announcements and result timestamps. Returns `''` when the timestamp is invalid.
 */
export function formatAnnouncementTime(
  isoTimestamp: string,
  timeZone?: string,
): string {
  if (!isoTimestamp.trim()) {
    return '';
  }
  const parsedMs = Date.parse(isoTimestamp);
  if (Number.isNaN(parsedMs)) {
    return '';
  }
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(parsedMs));
}
