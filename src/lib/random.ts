export const UINT32_RANGE = 0x1_0000_0000;
export const MAX_REJECTION_ATTEMPTS = 1024;

export type RandomUint32Provider = (
  buffer: Uint32Array<ArrayBuffer>,
) => Uint32Array<ArrayBuffer>;

export type RandomIntFn = (max: number) => number;

export interface RandomOptions {
  readonly randomInt?: RandomIntFn;
  readonly getRandomValues?: RandomUint32Provider;
}

export function defaultGetRandomUint32Values(
  buffer: Uint32Array<ArrayBuffer>,
): Uint32Array<ArrayBuffer> {
  if (
    typeof globalThis.crypto === 'undefined' ||
    typeof globalThis.crypto.getRandomValues !== 'function'
  ) {
    throw new Error(
      'Trình duyệt không hỗ trợ crypto.getRandomValues để tạo số ngẫu nhiên an toàn.',
    );
  }
  return globalThis.crypto.getRandomValues(buffer);
}

/**
 * Returns an unbiased integer in [0, max) using 32-bit rejection sampling.
 * Throws RangeError if max is not an integer in [1, 0x1_0000_0000].
 */
export function randomInt(
  max: number,
  getRandomValues: RandomUint32Provider = defaultGetRandomUint32Values,
): number {
  if (!Number.isInteger(max) || max < 1 || max > UINT32_RANGE) {
    throw new RangeError(
      `Giá trị max (${String(max)}) phải là số nguyên trong khoảng [1, ${UINT32_RANGE}].`,
    );
  }

  if (max === 1) {
    return 0;
  }

  // Largest multiple of max fitting inside 2^32 eliminates modulo bias.
  const rejectionLimit = Math.floor(UINT32_RANGE / max) * max;
  const buffer = new Uint32Array(1);

  for (let attempt = 0; attempt < MAX_REJECTION_ATTEMPTS; attempt += 1) {
    const filled = getRandomValues(buffer);
    const value = filled[0];
    if (value !== undefined && value < rejectionLimit) {
      return value % max;
    }
  }

  throw new Error('Không thể tạo số ngẫu nhiên an toàn sau nhiều lần thử.');
}

function resolveRandomInt(options?: RandomOptions): RandomIntFn {
  if (options?.randomInt) {
    return options.randomInt;
  }
  return (max) => randomInt(max, options?.getRandomValues);
}

function assertBoundedIndex(index: number, upperInclusive: number): void {
  if (!Number.isInteger(index) || index < 0 || index > upperInclusive) {
    throw new RangeError(
      `Chỉ số ngẫu nhiên (${String(index)}) phải là số nguyên trong [0, ${upperInclusive}].`,
    );
  }
}

/**
 * Pure Fisher-Yates (Durstenfeld) shuffle. Returns a new array; never mutates input.
 */
export function shuffleArray<T>(
  items: readonly T[],
  options?: RandomOptions,
): T[] {
  const nextInt = resolveRandomInt(options);
  const result = [...items];

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = nextInt(i + 1);
    assertBoundedIndex(j, i);

    const current = result[i];
    const picked = result[j];
    if (current !== undefined && picked !== undefined) {
      result[i] = picked;
      result[j] = current;
    }
  }

  return result;
}

/**
 * Pure uniform single-item selection. Throws RangeError if items is empty.
 */
export function pickRandomItem<T>(
  items: readonly T[],
  options?: RandomOptions,
): T {
  if (items.length === 0) {
    throw new RangeError('Danh sách rỗng, không thể chọn ngẫu nhiên.');
  }

  const nextInt = resolveRandomInt(options);
  const index = nextInt(items.length);
  assertBoundedIndex(index, items.length - 1);

  const chosen = items[index];
  if (chosen === undefined) {
    throw new RangeError('Không thể đọc phần tử tại vị trí được chọn.');
  }
  return chosen;
}
