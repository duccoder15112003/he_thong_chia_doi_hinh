import {
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  ROOM_CODE_REGEX,
} from '../../lib/router.ts';

const AMBIGUOUS_CHAR_PATTERN = /[0O1IL]/g;

export type JoinRoomCodeValidationResult =
  | { readonly ok: true; readonly code: string }
  | { readonly ok: false; readonly message: string };

export function validateJoinRoomCode(
  rawInput: string,
): JoinRoomCodeValidationResult {
  const normalized = normalizeRoomCode(rawInput);

  if (normalized.length === 0) {
    return {
      ok: false,
      message: `Vui lòng nhập mã phòng gồm ${ROOM_CODE_LENGTH} ký tự.`,
    };
  }

  const ambiguousMatches = normalized.match(AMBIGUOUS_CHAR_PATTERN);
  if (ambiguousMatches && ambiguousMatches.length > 0) {
    const uniqueBadChars = Array.from(new Set(ambiguousMatches));
    return {
      ok: false,
      message: `Mã phòng không dùng ký tự dễ nhầm (0, O, 1, I, L). Hãy kiểm tra lại: ${uniqueBadChars.join(', ')}.`,
    };
  }

  if (normalized.length !== ROOM_CODE_LENGTH) {
    return {
      ok: false,
      message: `Mã phòng phải có đúng ${ROOM_CODE_LENGTH} ký tự chữ và số.`,
    };
  }

  if (!ROOM_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      message: 'Mã phòng chỉ gồm chữ cái A–Z (trừ O, I, L) và số 2–9.',
    };
  }

  return {
    ok: true,
    code: normalized,
  };
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.clipboard?.writeText !== 'function'
  ) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
