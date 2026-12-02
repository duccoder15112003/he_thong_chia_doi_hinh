import {
  buildRoomPath,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  ROOM_CODE_REGEX,
  SAFE_ROOM_ALPHABET,
} from '../../lib/router.ts';

export {
  buildRoomPath,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  ROOM_CODE_REGEX,
  SAFE_ROOM_ALPHABET,
};

const ALPHABET_SIZE = SAFE_ROOM_ALPHABET.length; // 31
const BYTE_SPACE = 256;
// Largest multiple of 31 strictly below 256 is 8 * 31 = 248 (zero modulo bias)
const REJECTION_LIMIT = Math.floor(BYTE_SPACE / ALPHABET_SIZE) * ALPHABET_SIZE;
const RANDOM_BATCH_SIZE = 16;
const MAX_RANDOM_BATCHES = 64;

export type RandomValuesProvider = (
  buffer: Uint8Array<ArrayBuffer>,
) => Uint8Array<ArrayBuffer>;

function defaultGetRandomValues(
  buffer: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  if (
    typeof globalThis.crypto === 'undefined' ||
    typeof globalThis.crypto.getRandomValues !== 'function'
  ) {
    throw new Error(
      'Trình duyệt không hỗ trợ crypto.getRandomValues để tạo mã phòng an toàn.',
    );
  }
  return globalThis.crypto.getRandomValues(buffer);
}

export function generateRoomCode(
  getRandomValues: RandomValuesProvider = defaultGetRandomValues,
): string {
  let code = '';
  const buffer = new Uint8Array(RANDOM_BATCH_SIZE);

  for (
    let batch = 0;
    batch < MAX_RANDOM_BATCHES && code.length < ROOM_CODE_LENGTH;
    batch += 1
  ) {
    getRandomValues(buffer);
    for (const byte of buffer) {
      if (byte >= REJECTION_LIMIT) {
        continue;
      }
      const char = SAFE_ROOM_ALPHABET[byte % ALPHABET_SIZE];
      if (char) {
        code += char;
        if (code.length === ROOM_CODE_LENGTH) {
          return code;
        }
      }
    }
  }

  throw new Error('Không thể tạo mã phòng ngẫu nhiên sau nhiều lần thử.');
}
