import { describe, expect, it } from 'vitest';
import {
  MAX_REJECTION_ATTEMPTS,
  pickRandomItem,
  randomInt,
  shuffleArray,
  UINT32_RANGE,
} from './random.ts';

describe('random utilities', () => {
  describe('randomInt', () => {
    it('returns 0 immediately when max is 1 without invoking RNG', () => {
      let called = false;
      const value = randomInt(1, (buf) => {
        called = true;
        return buf;
      });
      expect(value).toBe(0);
      expect(called).toBe(false);
    });

    it('throws RangeError for invalid max values', () => {
      expect(() => randomInt(0)).toThrow(RangeError);
      expect(() => randomInt(-5)).toThrow(RangeError);
      expect(() => randomInt(1.5)).toThrow(RangeError);
      expect(() => randomInt(Number.NaN)).toThrow(RangeError);
      expect(() => randomInt(UINT32_RANGE + 1)).toThrow(RangeError);
    });

    it('rejects values >= rejectionLimit to avoid modulo bias', () => {
      // For max = 3, UINT32_RANGE % 3 === 1, so rejectionLimit = 4294967295 (0xffff_ffff).
      // Value 0xffff_ffff must be rejected; value 5 must be accepted -> 5 % 3 === 2.
      const scripted = [0xffff_ffff, 0xffff_ffff, 5];
      let callCount = 0;

      const value = randomInt(3, (buffer) => {
        buffer[0] = scripted[callCount] ?? 0;
        callCount += 1;
        return buffer;
      });

      expect(callCount).toBe(3);
      expect(value).toBe(2);
    });

    it('throws after MAX_REJECTION_ATTEMPTS when RNG never yields an unbiased sample', () => {
      let attempts = 0;
      expect(() =>
        randomInt(3, (buffer) => {
          attempts += 1;
          buffer[0] = 0xffff_ffff;
          return buffer;
        }),
      ).toThrow(/Không thể tạo số ngẫu nhiên/);
      expect(attempts).toBe(MAX_REJECTION_ATTEMPTS);
    });
  });

  describe('shuffleArray', () => {
    it('never mutates the input array and handles empty and single-item arrays', () => {
      const empty = Object.freeze([] as const);
      expect(shuffleArray(empty)).toEqual([]);

      const single = Object.freeze(['solo']);
      const shuffledSingle = shuffleArray(single);
      expect(shuffledSingle).toEqual(['solo']);
      expect(shuffledSingle).not.toBe(single);

      const original = Object.freeze(['a', 'b', 'c', 'd']);
      const copy = shuffleArray(original);
      expect(copy).not.toBe(original);
      expect([...copy].sort()).toEqual(['a', 'b', 'c', 'd']);
    });

    it('performs exact Fisher-Yates swaps with deterministic randomInt', () => {
      // Input: ['A', 'B', 'C', 'D']
      // i = 3, j = 0 -> ['D', 'B', 'C', 'A']
      // i = 2, j = 1 -> ['D', 'C', 'B', 'A']
      // i = 1, j = 0 -> ['C', 'D', 'B', 'A']
      const scriptedIndices = [0, 1, 0];
      let step = 0;

      const shuffled = shuffleArray(['A', 'B', 'C', 'D'], {
        randomInt: (max) => {
          const picked = scriptedIndices[step] ?? 0;
          step += 1;
          expect(max).toBe(4 - (step - 1));
          return picked;
        },
      });

      expect(shuffled).toEqual(['C', 'D', 'B', 'A']);
    });

    it('throws RangeError if injected randomInt returns an out-of-range or non-integer index', () => {
      expect(() =>
        shuffleArray([1, 2, 3], { randomInt: () => -1 }),
      ).toThrow(RangeError);
      expect(() =>
        shuffleArray([1, 2, 3], { randomInt: (max) => max }),
      ).toThrow(RangeError);
      expect(() =>
        shuffleArray([1, 2, 3], { randomInt: () => 0.5 }),
      ).toThrow(RangeError);
    });

    it('produces roughly uniform permutations of [1, 2, 3] with real crypto RNG', () => {
      const counts = new Map<string, number>();
      const totalRuns = 6000;

      for (let i = 0; i < totalRuns; i += 1) {
        const key = shuffleArray([1, 2, 3]).join(',');
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      expect(counts.size).toBe(6);
      for (const count of counts.values()) {
        // Expected = 1000 per permutation; wide 4-sigma safety margin [800, 1200]
        expect(count).toBeGreaterThan(800);
        expect(count).toBeLessThan(1200);
      }
    });
  });

  describe('pickRandomItem', () => {
    it('throws RangeError on empty array', () => {
      expect(() => pickRandomItem([])).toThrow(RangeError);
    });

    it('selects item using injected randomInt without mutating input', () => {
      const source = Object.freeze(['alpha', 'beta', 'gamma']);
      expect(pickRandomItem(source, { randomInt: () => 1 })).toBe('beta');
      expect(pickRandomItem(source, { randomInt: () => 2 })).toBe('gamma');
    });

    it('throws RangeError if injected randomInt returns invalid index', () => {
      expect(() =>
        pickRandomItem(['a', 'b'], { randomInt: () => 2 }),
      ).toThrow(RangeError);
    });
  });
});
