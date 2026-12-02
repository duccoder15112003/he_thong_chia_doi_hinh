import { z } from 'zod';
import { stripLoneSurrogates } from '../../lib/text.ts';

export const MAX_SLOTS_PER_ROOM = 20;
export const SLOT_LABEL_MIN = 1;
export const SLOT_LABEL_MAX = 60;

export const slotLabelSchema = z
  .string()
  .transform(stripLoneSurrogates)
  .pipe(
    z
      .string()
      .trim()
      .min(SLOT_LABEL_MIN, 'Vui lòng nhập tên khung giờ.')
      .max(SLOT_LABEL_MAX, `Khung giờ tối đa ${SLOT_LABEL_MAX} ký tự.`),
  );

export type SlotValidationResult =
  | { readonly ok: true; readonly label: string }
  | { readonly ok: false; readonly message: string };

export function validateSlotLabel(
  rawLabel: string,
  existingCount = 0,
): SlotValidationResult {
  if (existingCount >= MAX_SLOTS_PER_ROOM) {
    return {
      ok: false,
      message: `Đã đạt tối đa ${MAX_SLOTS_PER_ROOM} khung giờ cho phòng này.`,
    };
  }

  const parsed = slotLabelSchema.safeParse(rawLabel);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Khung giờ không hợp lệ.',
    };
  }

  return {
    ok: true,
    label: parsed.data,
  };
}
