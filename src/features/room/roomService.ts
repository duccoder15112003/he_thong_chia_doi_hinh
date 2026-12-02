import type { Database } from '../../lib/database.types.ts';
import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { supportedGameSchema } from './games.ts';
import { generateRoomCode } from './roomCode.ts';
import type { Room, SupportedGameId } from './types.ts';

export const ROOM_COLUMNS =
  'code, host, game, teams, bracket, last, created_at';
export const MAX_CREATE_ROOM_ATTEMPTS = 5;
const UNIQUE_VIOLATION_CODE = '23505';

type RoomRow = Database['public']['Tables']['rooms']['Row'];

export class RoomServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'RoomServiceError';
    this.appError = appError;
  }
}

export function toRoomAppError(error: unknown): AppError {
  if (error instanceof RoomServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

export function mapRoomRow(row: RoomRow): Room {
  return {
    code: row.code,
    host: row.host,
    game: row.game,
    teams: row.teams,
    bracket: row.bracket,
    last: row.last,
    createdAt: row.created_at,
  };
}

export async function createRoom(
  game: SupportedGameId,
  hostId: string,
): Promise<Room> {
  const parsedGame = supportedGameSchema.safeParse(game);
  if (!parsedGame.success) {
    throw new RoomServiceError({
      title: 'Game không hợp lệ',
      message:
        parsedGame.error.issues[0]?.message ?? 'Game được chọn không hợp lệ.',
      actionHint: 'Vui lòng chọn lại một game trong danh sách.',
    });
  }

  const trimmedHostId = hostId.trim();
  if (!trimmedHostId) {
    throw new RoomServiceError({
      title: 'Chưa xác định người tạo phòng',
      message: 'Phiên đăng nhập hiện tại không hợp lệ.',
      actionHint: 'Vui lòng tải lại trang hoặc đăng nhập lại.',
    });
  }

  try {
    const supabase = getSupabaseClient();

    for (let attempt = 0; attempt < MAX_CREATE_ROOM_ATTEMPTS; attempt += 1) {
      const code = generateRoomCode();
      const { data, error } = await supabase
        .from('rooms')
        .insert({
          code,
          game: parsedGame.data,
          host: trimmedHostId,
        })
        .select(ROOM_COLUMNS)
        .single();

      if (!error && data) {
        return mapRoomRow(data);
      }

      if (error?.code === UNIQUE_VIOLATION_CODE) {
        continue;
      }

      throw new RoomServiceError(mapErrorToVietnamese(error));
    }

    throw new RoomServiceError({
      title: 'Không thể tạo mã phòng',
      message: 'Mã phòng sinh ngẫu nhiên bị trùng quá số lần cho phép.',
      actionHint: 'Vui lòng bấm Tạo phòng lại.',
    });
  } catch (error) {
    throw new RoomServiceError(toRoomAppError(error));
  }
}

export async function fetchRoom(rawCode: string): Promise<Room | null> {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    return null;
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .select(ROOM_COLUMNS)
      .eq('code', code)
      .maybeSingle();

    if (error) {
      throw new RoomServiceError(mapErrorToVietnamese(error));
    }

    return data ? mapRoomRow(data) : null;
  } catch (error) {
    throw new RoomServiceError(toRoomAppError(error));
  }
}

export async function updateRoomGame(
  rawCode: string,
  game: SupportedGameId,
): Promise<Room> {
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new RoomServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại mã phòng rồi thử lại.',
    });
  }

  const parsedGame = supportedGameSchema.safeParse(game);
  if (!parsedGame.success) {
    throw new RoomServiceError({
      title: 'Game không hợp lệ',
      message:
        parsedGame.error.issues[0]?.message ?? 'Game được chọn không hợp lệ.',
      actionHint: 'Vui lòng chọn lại một game trong danh sách.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('rooms')
      .update({ game: parsedGame.data })
      .eq('code', code)
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (error) {
      throw new RoomServiceError(mapErrorToVietnamese(error));
    }

    if (!data) {
      throw new RoomServiceError({
        title: 'Không thể cập nhật phòng',
        message: 'Phòng không tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Kiểm tra lại mã phòng hoặc quyền chủ phòng rồi thử lại.',
      });
    }

    return mapRoomRow(data);
  } catch (error) {
    throw new RoomServiceError(toRoomAppError(error));
  }
}
