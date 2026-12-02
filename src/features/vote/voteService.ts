import type { Database } from '../../lib/database.types.ts';
import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { MAX_SLOTS_PER_ROOM, validateSlotLabel } from './schemas.ts';
import type { ToggleVoteResult, VoteSlot } from './types.ts';

export const SLOT_COLUMNS = 'id, room, label, n, created_at';
const CHECK_VIOLATION_CODE = '23514';
const UNIQUE_VIOLATION_CODE = '23505';
const FOREIGN_KEY_VIOLATION_CODE = '23503';
const INSUFFICIENT_PRIVILEGE_CODE = '42501';

type SlotRow = Database['public']['Tables']['slots']['Row'];

export class VoteServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'VoteServiceError';
    this.appError = appError;
  }
}

function readErrorMeta(error: unknown): { code: string; message: string } {
  if (typeof error !== 'object' || error === null) {
    return { code: '', message: '' };
  }

  const record = error as { readonly code?: unknown; readonly message?: unknown };
  const code = typeof record.code === 'string' ? record.code.trim() : '';
  const message =
    typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return { code, message };
}

export function toVoteAppError(error: unknown): AppError {
  if (error instanceof VoteServiceError) {
    return error.appError;
  }

  const { code, message } = readErrorMeta(error);

  if (code === CHECK_VIOLATION_CODE) {
    if (message.includes('maximum of 20 slots')) {
      return {
        title: 'Đã đạt giới hạn khung giờ',
        message: `Mỗi phòng chỉ được tạo tối đa ${MAX_SLOTS_PER_ROOM} khung giờ.`,
        actionHint:
          'Xóa bớt khung giờ cũ (nếu bạn là chủ phòng) hoặc bình chọn vào các khung giờ hiện có.',
      };
    }

    return {
      title: 'Khung giờ không hợp lệ',
      message: 'Tên khung giờ phải từ 1 đến 60 ký tự.',
      actionHint: 'Kiểm tra lại nội dung khung giờ rồi thử lại.',
    };
  }

  if (code === FOREIGN_KEY_VIOLATION_CODE) {
    return {
      title: 'Khung giờ không còn tồn tại',
      message: 'Khung giờ này đã bị chủ phòng xóa hoặc phòng không còn tồn tại.',
      actionHint: 'Danh sách khung giờ sẽ được tải lại để cập nhật mới nhất.',
    };
  }

  if (code === INSUFFICIENT_PRIVILEGE_CODE) {
    return {
      title: 'Không có quyền thao tác',
      message: 'Bạn không có quyền thực hiện thao tác này.',
      actionHint: 'Chỉ chủ phòng (host) mới có quyền xóa khung giờ.',
    };
  }

  return mapErrorToVietnamese(error);
}

function mapSlotRow(row: SlotRow, votedSlotIds: ReadonlySet<string>): VoteSlot {
  return {
    id: row.id,
    room: row.room,
    label: row.label,
    n: row.n,
    createdAt: row.created_at,
    votedByMe: votedSlotIds.has(row.id),
  };
}

function requireValidRoomCode(rawRoomCode: string): string {
  const code = normalizeRoomCode(rawRoomCode);
  if (!isValidRoomCode(code)) {
    throw new VoteServiceError({
      title: 'Mã phòng không hợp lệ',
      message: 'Mã phòng phải gồm đúng 6 ký tự hợp lệ.',
      actionHint: 'Kiểm tra lại đường dẫn phòng rồi thử lại.',
    });
  }
  return code;
}

function requireNonEmptySlotId(rawSlotId: string): string {
  const trimmed = rawSlotId.trim();
  if (!trimmed) {
    throw new VoteServiceError({
      title: 'Khung giờ không hợp lệ',
      message: 'Không xác định được mã khung giờ cần thao tác.',
      actionHint: 'Tải lại danh sách khung giờ rồi thử lại.',
    });
  }
  return trimmed;
}

export async function fetchRoomVotesState(
  rawRoomCode: string,
): Promise<VoteSlot[]> {
  const code = requireValidRoomCode(rawRoomCode);

  try {
    const supabase = getSupabaseClient();
    const { data: slotRows, error: slotsError } = await supabase
      .from('slots')
      .select(SLOT_COLUMNS)
      .eq('room', code)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (slotsError) {
      throw new VoteServiceError(toVoteAppError(slotsError));
    }

    if (!slotRows || slotRows.length === 0) {
      return [];
    }

    const slotIds = slotRows.map((row) => row.id);
    const { data: voteRows, error: votesError } = await supabase
      .from('votes')
      .select('slot')
      .in('slot', slotIds);

    if (votesError) {
      throw new VoteServiceError(toVoteAppError(votesError));
    }

    const votedSlotIds = new Set((voteRows ?? []).map((row) => row.slot));
    return slotRows.map((row) => mapSlotRow(row, votedSlotIds));
  } catch (error) {
    throw new VoteServiceError(toVoteAppError(error));
  }
}

export async function addSlot(
  rawRoomCode: string,
  rawLabel: string,
  existingCount = 0,
): Promise<VoteSlot> {
  const code = requireValidRoomCode(rawRoomCode);
  const validation = validateSlotLabel(rawLabel, existingCount);
  if (!validation.ok) {
    throw new VoteServiceError({
      title: 'Không thể thêm khung giờ',
      message: validation.message,
      actionHint: 'Kiểm tra lại tên khung giờ hoặc số lượng hiện có rồi thử lại.',
    });
  }

  try {
    const { data, error } = await getSupabaseClient()
      .from('slots')
      .insert({
        room: code,
        label: validation.label,
        n: 0,
      })
      .select(SLOT_COLUMNS)
      .single();

    if (error || !data) {
      throw new VoteServiceError(toVoteAppError(error));
    }

    return mapSlotRow(data, new Set());
  } catch (error) {
    throw new VoteServiceError(toVoteAppError(error));
  }
}

export async function castVote(slotId: string): Promise<ToggleVoteResult> {
  const trimmedSlotId = requireNonEmptySlotId(slotId);

  try {
    const { error } = await getSupabaseClient()
      .from('votes')
      .insert({ slot: trimmedSlotId });

    if (error) {
      if (error.code === UNIQUE_VIOLATION_CODE) {
        return { slotId: trimmedSlotId, votedByMe: true, changed: false };
      }
      throw new VoteServiceError(toVoteAppError(error));
    }

    return { slotId: trimmedSlotId, votedByMe: true, changed: true };
  } catch (error) {
    throw new VoteServiceError(toVoteAppError(error));
  }
}

export async function removeVote(slotId: string): Promise<ToggleVoteResult> {
  const trimmedSlotId = requireNonEmptySlotId(slotId);

  try {
    const { data, error } = await getSupabaseClient()
      .from('votes')
      .delete()
      .eq('slot', trimmedSlotId)
      .select('slot');

    if (error) {
      throw new VoteServiceError(toVoteAppError(error));
    }

    return {
      slotId: trimmedSlotId,
      votedByMe: false,
      changed: (data?.length ?? 0) > 0,
    };
  } catch (error) {
    throw new VoteServiceError(toVoteAppError(error));
  }
}

export async function deleteSlot(slotId: string): Promise<void> {
  const trimmedSlotId = requireNonEmptySlotId(slotId);

  try {
    const { data, error } = await getSupabaseClient()
      .from('slots')
      .delete()
      .eq('id', trimmedSlotId)
      .select('id')
      .maybeSingle();

    if (error) {
      throw new VoteServiceError(toVoteAppError(error));
    }

    if (!data) {
      throw new VoteServiceError({
        title: 'Không thể xóa khung giờ',
        message:
          'Khung giờ không còn tồn tại hoặc bạn không phải chủ phòng (host).',
        actionHint: 'Tải lại danh sách để cập nhật trạng thái mới nhất.',
      });
    }
  } catch (error) {
    throw new VoteServiceError(toVoteAppError(error));
  }
}
