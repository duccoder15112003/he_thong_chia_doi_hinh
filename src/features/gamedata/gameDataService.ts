import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { mapRoomRow, ROOM_COLUMNS } from '../room/roomService.ts';
import type { Room } from '../room/types.ts';
import { gameRandomResultSchema, toGameRandomJson } from './schemas.ts';
import type { GameRandomResult } from './types.ts';

export class GameDataServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'GameDataServiceError';
    this.appError = appError;
  }
}

export function toGameDataAppError(error: unknown): AppError {
  if (error instanceof GameDataServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

function validateRoomCodeOrThrow(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new GameDataServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại mã phòng rồi thử lại.',
    });
  }
  return code;
}

export async function saveRoomGameRandom(
  rawCode: string,
  result: GameRandomResult,
): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);
  const parsed = gameRandomResultSchema.safeParse(result);
  if (!parsed.success) {
    throw new GameDataServiceError({
      title: 'Dữ liệu random không hợp lệ',
      message:
        parsed.error.issues[0]?.message ??
        'Kết quả random không đáp ứng định dạng hợp lệ.',
      actionHint: 'Vui lòng thực hiện random lại.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ last: toGameRandomJson(parsed.data) })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new GameDataServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new GameDataServiceError({
        title: 'Không thể lưu kết quả random',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint:
          'Chỉ chủ phòng mới có quyền công bố kết quả random cho cả phòng.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new GameDataServiceError(toGameDataAppError(error));
  }
}

export async function clearRoomGameRandom(rawCode: string): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ last: null })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new GameDataServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new GameDataServiceError({
        title: 'Không thể xóa kết quả random',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền xóa kết quả random của phòng.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new GameDataServiceError(toGameDataAppError(error));
  }
}
