import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { mapRoomRow, ROOM_COLUMNS } from '../room/roomService.ts';
import type { Room } from '../room/types.ts';
import { drawResultSchema, toDrawResultJson } from './schemas.ts';
import type { DrawResult } from './types.ts';

export class DrawServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'DrawServiceError';
    this.appError = appError;
  }
}

export function toDrawAppError(error: unknown): AppError {
  if (error instanceof DrawServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

function validateRoomCodeOrThrow(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new DrawServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại mã phòng rồi thử lại.',
    });
  }
  return code;
}

export async function saveRoomDrawResult(
  rawCode: string,
  result: DrawResult,
): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);
  const parsed = drawResultSchema.safeParse(result);
  if (!parsed.success) {
    throw new DrawServiceError({
      title: 'Dữ liệu bốc thăm không hợp lệ',
      message:
        parsed.error.issues[0]?.message ??
        'Kết quả bốc thăm không đáp ứng định dạng hợp lệ.',
      actionHint: 'Vui lòng thực hiện bốc thăm lại.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ last: toDrawResultJson(parsed.data) })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new DrawServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new DrawServiceError({
        title: 'Không thể lưu kết quả bốc thăm',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền bốc thăm cho phòng này.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new DrawServiceError(toDrawAppError(error));
  }
}

export async function clearRoomLast(rawCode: string): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ last: null })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new DrawServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new DrawServiceError({
        title: 'Không thể xóa kết quả bốc thăm',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền xóa kết quả bốc thăm.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new DrawServiceError(toDrawAppError(error));
  }
}
