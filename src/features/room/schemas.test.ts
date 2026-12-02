import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextSafely, validateJoinRoomCode } from './schemas.ts';

describe('validateJoinRoomCode', () => {
  it('accepts valid 6-char codes such as GAME24 and normalizes whitespace/case', () => {
    expect(validateJoinRoomCode('GAME24')).toEqual({
      ok: true,
      code: 'GAME24',
    });
    expect(validateJoinRoomCode('  ab23cd  ')).toEqual({
      ok: true,
      code: 'AB23CD',
    });
  });

  it('rejects empty inputs', () => {
    expect(validateJoinRoomCode('   ')).toEqual({
      ok: false,
      message: 'Vui lòng nhập mã phòng gồm 6 ký tự.',
    });
  });

  it('reports specific ambiguous characters 0, O, 1, I, L in Vietnamese', () => {
    const result = validateJoinRoomCode('A0o1il');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain('0, O, 1, I, L');
      expect(result.message).toContain('0');
      expect(result.message).toContain('O');
      expect(result.message).toContain('1');
      expect(result.message).toContain('I');
      expect(result.message).toContain('L');
    }
  });

  it('rejects short, long, and non-alphanumeric inputs', () => {
    expect(validateJoinRoomCode('AB23C')).toEqual({
      ok: false,
      message: 'Mã phòng phải có đúng 6 ký tự chữ và số.',
    });
    expect(validateJoinRoomCode('AB23CD9')).toEqual({
      ok: false,
      message: 'Mã phòng phải có đúng 6 ký tự chữ và số.',
    });
    expect(validateJoinRoomCode('AB23-D')).toEqual({
      ok: false,
      message: 'Mã phòng chỉ gồm chữ cái A–Z (trừ O, I, L) và số 2–9.',
    });
  });
});

describe('copyTextSafely', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns true when navigator.clipboard.writeText resolves', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    const ok = await copyTextSafely('https://example.com/r/GAME24');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.com/r/GAME24');
  });

  it('returns false when clipboard API is missing or rejects', async () => {
    vi.stubGlobal('navigator', {});
    expect(await copyTextSafely('https://example.com/r/GAME24')).toBe(false);

    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    });
    expect(await copyTextSafely('https://example.com/r/GAME24')).toBe(false);
  });
});
