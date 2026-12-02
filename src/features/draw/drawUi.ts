import { formatAnnouncementTime } from '../../lib/text.ts';
import {
  DRAW_ITEM_MAX_LENGTH,
  DRAW_MAX_ITEMS,
  DRAW_MIN_ITEMS_ORDER,
} from './schemas.ts';
import type {
  CustomListParseResult,
  DrawMode,
  ParsedDrawLastResult,
} from './types.ts';

export function getDrawAnnouncementText(
  parsedLastDraw: ParsedDrawLastResult,
  timeZone?: string,
): string {
  if (parsedLastDraw.status !== 'ok') {
    return '';
  }

  const timeLabel = formatAnnouncementTime(
    parsedLastDraw.data.createdAt,
    timeZone,
  );
  const timeSuffix = timeLabel ? ` lúc ${timeLabel}` : '';

  if (parsedLastDraw.data.kind === 'draw_one') {
    return `Kết quả bốc 1: ${parsedLastDraw.data.winner.label}${timeSuffix}.`;
  }

  return `Đã xáo thứ tự ${parsedLastDraw.data.items.length} mục${timeSuffix}.`;
}

export interface CustomDrawValidationInput {
  readonly mode: DrawMode;
  readonly customText: string;
  readonly parsedCustom: CustomListParseResult;
  readonly hasBlurredCustom: boolean;
  readonly hasAttemptedCustomSubmit: boolean;
}

export interface CustomDrawValidationState {
  readonly errorMessage: string | undefined;
  readonly description: string;
}

export function deriveCustomDrawValidation({
  mode,
  customText,
  parsedCustom,
  hasBlurredCustom,
  hasAttemptedCustomSubmit,
}: CustomDrawValidationInput): CustomDrawValidationState {
  const customHelpPrefix =
    mode === 'shuffle_order'
      ? `Mỗi dòng 1 mục (tối thiểu ${DRAW_MIN_ITEMS_ORDER} mục, tối đa ${DRAW_MAX_ITEMS} mục, mỗi mục tối đa ${DRAW_ITEM_MAX_LENGTH} ký tự).`
      : `Mỗi dòng 1 mục (tối đa ${DRAW_MAX_ITEMS} mục, mỗi mục tối đa ${DRAW_ITEM_MAX_LENGTH} ký tự).`;

  const hasNonWhitespaceText = customText.trim().length > 0;
  const candidateCount = parsedCustom.ok ? parsedCustom.items.length : 0;

  const description =
    hasNonWhitespaceText && !parsedCustom.ok
      ? `${customHelpPrefix} Danh sách hiện có lỗi bên dưới.`
      : `${customHelpPrefix} Hiện nhận diện ${candidateCount} mục hợp lệ.`;

  let errorMessage: string | undefined;

  if (!hasNonWhitespaceText) {
    if (hasAttemptedCustomSubmit) {
      errorMessage = parsedCustom.ok
        ? 'Vui lòng nhập ít nhất 1 mục (mỗi dòng 1 mục).'
        : parsedCustom.message;
    }
  } else if (!parsedCustom.ok) {
    // Hard limits (>20k chars, >80 code points/line, >100 items, or control-char-only) surface immediately.
    errorMessage = parsedCustom.message;
  } else if (
    mode === 'shuffle_order' &&
    parsedCustom.items.length < DRAW_MIN_ITEMS_ORDER &&
    (hasBlurredCustom || hasAttemptedCustomSubmit)
  ) {
    errorMessage = `Cần ít nhất ${DRAW_MIN_ITEMS_ORDER} mục để xáo thứ tự.`;
  }

  return {
    errorMessage,
    description,
  };
}
