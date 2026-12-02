import { describe, expect, it } from 'vitest';
import {
  MAX_SLOTS_PER_ROOM,
  SLOT_LABEL_MAX,
  slotLabelSchema,
  validateSlotLabel,
} from './schemas.ts';

describe('vote schemas', () => {
  it('trims valid slot labels and accepts 1..60 characters', () => {
    const parsed = slotLabelSchema.safeParse('  Tối thứ 6 - 20:00  ');
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toBe('Tối thứ 6 - 20:00');
    }

    expect(validateSlotLabel('A', 0)).toEqual({ ok: true, label: 'A' });
    const exactMax = 'x'.repeat(SLOT_LABEL_MAX);
    expect(validateSlotLabel(exactMax, 19)).toEqual({
      ok: true,
      label: exactMax,
    });
  });

  it('rejects empty or whitespace-only slot labels', () => {
    expect(validateSlotLabel('', 0)).toEqual({
      ok: false,
      message: 'Vui lòng nhập tên khung giờ.',
    });
    expect(validateSlotLabel('   \t\n  ', 0)).toEqual({
      ok: false,
      message: 'Vui lòng nhập tên khung giờ.',
    });
  });

  it('rejects labels exceeding 60 characters after trimming', () => {
    const paddedValid = `  ${'a'.repeat(SLOT_LABEL_MAX)}  `;
    expect(validateSlotLabel(paddedValid, 0)).toEqual({
      ok: true,
      label: 'a'.repeat(SLOT_LABEL_MAX),
    });

    const tooLong = 'a'.repeat(SLOT_LABEL_MAX + 1);
    expect(validateSlotLabel(tooLong, 0)).toEqual({
      ok: false,
      message: `Khung giờ tối đa ${SLOT_LABEL_MAX} ký tự.`,
    });
  });

  it('rejects adding slots when room already has 20 slots', () => {
    expect(validateSlotLabel('21:00', MAX_SLOTS_PER_ROOM - 1)).toEqual({
      ok: true,
      label: '21:00',
    });
    expect(validateSlotLabel('21:00', MAX_SLOTS_PER_ROOM)).toEqual({
      ok: false,
      message: `Đã đạt tối đa ${MAX_SLOTS_PER_ROOM} khung giờ cho phòng này.`,
    });
  });

  it('handles astral emojis by code points and strips lone surrogates in slot labels', () => {
    const sixtyEmojis = '😀'.repeat(SLOT_LABEL_MAX);
    expect(validateSlotLabel(sixtyEmojis, 0)).toEqual({
      ok: true,
      label: sixtyEmojis,
    });

    const sixtyOneEmojis = '😀'.repeat(SLOT_LABEL_MAX + 1);
    expect(validateSlotLabel(sixtyOneEmojis, 0).ok).toBe(false);

    const exactMix = `${'a'.repeat(SLOT_LABEL_MAX - 1)}😀`;
    expect(validateSlotLabel(exactMix, 0)).toEqual({
      ok: true,
      label: exactMix,
    });

    expect(validateSlotLabel('\uD83D', 0)).toEqual({
      ok: false,
      message: 'Vui lòng nhập tên khung giờ.',
    });

    expect(validateSlotLabel('Tối thứ 6 \uD83D', 0)).toEqual({
      ok: true,
      label: 'Tối thứ 6',
    });
  });
});
