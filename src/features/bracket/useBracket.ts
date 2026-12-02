import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import {
  generateKnockoutBracket,
  toOnlineBracketParticipants,
  toTeamBracketParticipants,
  toggleMatchWinner,
} from './bracketEngine.ts';
import {
  clearRoomBracket,
  saveRoomBracket,
  toBracketAppError,
} from './bracketService.ts';
import { parseBracketState } from './schemas.ts';
import type {
  BracketMode,
  UseBracketOptions,
  UseBracketResult,
} from './types.ts';

export function useBracket({
  room,
  isHost,
  onlineUsers,
  parsedTeams,
  onMutated,
  onRefreshRoom,
}: UseBracketOptions): UseBracketResult {
  const [isSaving, setIsSaving] = useState(false);
  const [mutationError, setMutationError] = useState<AppError | null>(null);
  const inFlightRef = useRef(false);

  const parsedBracket = useMemo(
    () => parseBracketState(room?.bracket ?? null),
    [room?.bracket],
  );

  const generateBracket = useCallback(
    async (mode: BracketMode): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      if (!room || !isHost) {
        setMutationError({
          title: 'Không có quyền tạo bảng đấu',
          message: 'Chỉ chủ phòng mới có quyền tạo bảng đấu loại trực tiếp.',
          actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác này.',
        });
        return false;
      }

      if (mode === 'teams' && parsedTeams.status !== 'ok') {
        setMutationError({
          title: 'Chưa thể tạo bảng đấu theo team',
          message:
            parsedTeams.status === 'malformed'
              ? 'Dữ liệu team hiện tại của phòng không hợp lệ.'
              : 'Phòng chưa có danh sách team được lưu.',
          actionHint:
            'Hãy vào tab Chia team để chia và lưu team trước, hoặc chọn nguồn Người đang online.',
        });
        return false;
      }

      const participants =
        mode === 'teams'
          ? toTeamBracketParticipants(parsedTeams)
          : toOnlineBracketParticipants(onlineUsers);

      const generated = generateKnockoutBracket({ mode, participants });
      if (!generated.ok) {
        setMutationError({
          title: 'Không thể tạo bảng đấu',
          message: generated.message,
          actionHint:
            mode === 'teams'
              ? 'Đảm bảo phòng có ít nhất 2 team hợp lệ.'
              : 'Đợi thêm người vào phòng (từ 2 đến 64 người online).',
        });
        return false;
      }

      inFlightRef.current = true;
      setIsSaving(true);
      setMutationError(null);

      try {
        await saveRoomBracket(room.code, generated.data);
        await onRefreshRoom();
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toBracketAppError(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsSaving(false);
      }
    },
    [isHost, onMutated, onRefreshRoom, onlineUsers, parsedTeams, room],
  );

  const toggleWinner = useCallback(
    async (matchId: string, participantId: string): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      if (!room || !isHost) {
        setMutationError({
          title: 'Không có quyền cập nhật kết quả',
          message: 'Chỉ chủ phòng mới có quyền chọn đội/người thắng.',
          actionHint: 'Hãy nhờ chủ phòng cập nhật kết quả trận đấu.',
        });
        return false;
      }

      if (parsedBracket.status !== 'ok') {
        setMutationError({
          title: 'Chưa có bảng đấu hợp lệ',
          message: 'Bảng đấu hiện chưa sẵn sàng để cập nhật kết quả.',
          actionHint: 'Hãy tạo bảng đấu trước khi chọn bên thắng.',
        });
        return false;
      }

      const updated = toggleMatchWinner(
        parsedBracket.data,
        matchId,
        participantId,
      );
      if (!updated.ok) {
        setMutationError({
          title: 'Không thể cập nhật trận đấu',
          message: updated.message,
          actionHint:
            'Chỉ có thể chọn bên thắng cho các trận đã đủ hai đối thủ.',
        });
        return false;
      }

      inFlightRef.current = true;
      setIsSaving(true);
      setMutationError(null);

      try {
        await saveRoomBracket(room.code, updated.data);
        await onRefreshRoom();
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toBracketAppError(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsSaving(false);
      }
    },
    [isHost, onMutated, onRefreshRoom, parsedBracket, room],
  );

  const clearBracket = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) {
      return false;
    }

    if (!room || !isHost) {
      setMutationError({
        title: 'Không có quyền xóa bảng đấu',
        message: 'Chỉ chủ phòng mới có quyền xóa bảng đấu của phòng.',
        actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác này.',
      });
      return false;
    }

    inFlightRef.current = true;
    setIsSaving(true);
    setMutationError(null);

    try {
      await clearRoomBracket(room.code);
      await onRefreshRoom();
      await onMutated();
      return true;
    } catch (err) {
      setMutationError(toBracketAppError(err));
      return false;
    } finally {
      inFlightRef.current = false;
      setIsSaving(false);
    }
  }, [isHost, onMutated, onRefreshRoom, room]);

  const clearMutationError = useCallback(() => {
    setMutationError(null);
  }, []);

  return {
    parsedBracket,
    isSaving,
    mutationError,
    generateBracket,
    toggleWinner,
    clearBracket,
    clearMutationError,
  };
}
