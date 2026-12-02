import { describe, expect, it } from 'vitest';
import { GAME_OPTIONS, getGameLabel, isSupportedGameId } from './games.ts';
import {
  generateRoomCode,
  ROOM_CODE_LENGTH,
  ROOM_CODE_REGEX,
  SAFE_ROOM_ALPHABET,
} from './roomCode.ts';

describe('generateRoomCode', () => {
  it('uses a 31-character alphabet excluding 0, O, 1, I, L and generates 6-char codes', () => {
    expect(SAFE_ROOM_ALPHABET).toHaveLength(31);
    for (const ambiguous of ['0', 'O', '1', 'I', 'L']) {
      expect(SAFE_ROOM_ALPHABET).not.toContain(ambiguous);
    }

    const code = generateRoomCode();
    expect(code).toHaveLength(ROOM_CODE_LENGTH);
    expect(ROOM_CODE_REGEX.test(code)).toBe(true);
  });

  it('rejects bytes >= 248 (rejection sampling) and accepts byte 247 with zero modulo bias', () => {
    const scriptedBytes = [
      248, 249, 250, 251, 252, 253, 254, 255, // all rejected (>= 248)
      247, // 247 % 31 === 30 -> 'Z'
      0, // 0 % 31 === 0 -> '2'
      1, // 1 % 31 === 1 -> '3'
      31, // 31 % 31 === 0 -> '2'
      62, // 62 % 31 === 0 -> '2'
      246, // 246 % 31 === 29 -> 'Y'
      8, 9, // unused remainder of 16-byte buffer
    ];

    const code = generateRoomCode((buffer) => {
      for (let i = 0; i < buffer.length; i += 1) {
        buffer[i] = scriptedBytes[i] ?? 255;
      }
      return buffer;
    });

    expect(code).toBe('Z2322Y');
  });

  it('throws if random source repeatedly produces rejected bytes', () => {
    expect(() =>
      generateRoomCode((buffer) => {
        buffer.fill(255);
        return buffer;
      }),
    ).toThrow(/Không thể tạo mã phòng/);
  });

  it('produces reasonably uniform character distribution across 3,100 generated codes', () => {
    const counts = new Map<string, number>();
    for (const char of SAFE_ROOM_ALPHABET) {
      counts.set(char, 0);
    }

    const totalCodes = 3100;
    for (let i = 0; i < totalCodes; i += 1) {
      const code = generateRoomCode();
      expect(ROOM_CODE_REGEX.test(code)).toBe(true);
      for (const char of code) {
        counts.set(char, (counts.get(char) ?? 0) + 1);
      }
    }

    // Expected frequency per character = (3100 * 6) / 31 = 600
    for (const char of SAFE_ROOM_ALPHABET) {
      const count = counts.get(char) ?? 0;
      expect(count).toBeGreaterThan(400);
      expect(count).toBeLessThan(800);
    }
  });
});

describe('game presets lookup', () => {
  it('exposes all 4 supported games and resolves labels safely', () => {
    expect(GAME_OPTIONS.map((item) => item.id)).toEqual([
      'lien-quan',
      'lmht',
      'valorant',
      'cs2',
    ]);
    expect(isSupportedGameId('lien-quan')).toBe(true);
    expect(isSupportedGameId('unknown-game')).toBe(false);
    expect(getGameLabel('lien-quan')).toBe('Liên Quân');
    expect(getGameLabel('lmht')).toBe('LMHT');
    expect(getGameLabel('valorant')).toBe('Valorant');
    expect(getGameLabel('cs2')).toBe('CS2');
    expect(getGameLabel('dota-2')).toBe('dota-2');
    expect(getGameLabel('   ')).toBe('Chưa rõ game');
  });
});
