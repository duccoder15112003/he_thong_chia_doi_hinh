import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { mapRoomRow, ROOM_COLUMNS } from '../room/roomService.ts';
import type { Room } from '../room/types.ts';
import { teamsStateSchema, toTeamsJson } from './schemas.ts';
import type { TeamsState } from './types.ts';

export class TeamsServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'TeamsServiceError';
    this.appError = appError;
  }
}

export function toTeamsAppError(error: unknown): AppError {
  if (error instanceof TeamsServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

function validateRoomCodeOrThrow(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new TeamsServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại mã phòng rồi thử lại.',
    });
  }
  return code;
}

export async function saveRoomTeams(
  rawCode: string,
  teamsState: TeamsState,
): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);
  const parsed = teamsStateSchema.safeParse(teamsState);
  if (!parsed.success) {
    throw new TeamsServiceError({
      title: 'Dữ liệu chia team không hợp lệ',
      message:
        parsed.error.issues[0]?.message ??
        'Danh sách team không đáp ứng định dạng hợp lệ.',
      actionHint: 'Vui lòng thực hiện chia lại team.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ teams: toTeamsJson(parsed.data) })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new TeamsServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new TeamsServiceError({
        title: 'Không thể lưu kết quả chia team',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền chia team cho phòng này.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new TeamsServiceError(toTeamsAppError(error));
  }
}

export async function clearRoomTeams(rawCode: string): Promise<Room> {
  const code = validateRoomCodeOrThrow(rawCode);

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ teams: null })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new TeamsServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new TeamsServiceError({
        title: 'Không thể xóa kết quả chia team',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Chỉ chủ phòng mới có quyền xóa kết quả chia team.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new TeamsServiceError(toTeamsAppError(error));
  }
}
