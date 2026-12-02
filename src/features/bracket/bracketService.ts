import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { mapRoomRow, ROOM_COLUMNS } from '../room/roomService.ts';
import type { Room } from '../room/types.ts';
import { bracketStateSchema, toBracketJson } from './schemas.ts';
import type { BracketState } from './types.ts';

export class BracketServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'BracketServiceError';
    this.appError = appError;
  }
}

export function toBracketAppError(error: unknown): AppError {
  if (error instanceof BracketServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

function validateRoomCodeOrThrow(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new BracketServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại mã phòng rồi thử lại.',
    });
  }
  return code;
}

export async function saveRoomBracket(
  rawCode: string,
  bracketState: BracketState,
): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);
  const parsed = bracketStateSchema.safeParse(bracketState);
  if (!parsed.success) {
    throw new BracketServiceError({
      title: 'Dữ liệu bảng đấu không hợp lệ',
      message:
        parsed.error.issues[0]?.message ??
        'Bảng đấu không đáp ứng cấu trúc hợp lệ.',
      actionHint: 'Vui lòng tạo lại bảng đấu.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ bracket: toBracketJson(parsed.data) })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new BracketServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new BracketServiceError({
        title: 'Không thể lưu bảng đấu',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền cập nhật bảng đấu của phòng.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new BracketServiceError(toBracketAppError(error));
  }
}

export async function clearRoomBracket(rawCode: string): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ bracket: null })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new BracketServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new BracketServiceError({
        title: 'Không thể xóa bảng đấu',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền xóa bảng đấu của phòng.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new BracketServiceError(toBracketAppError(error));
  }
}
