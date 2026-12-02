import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import { parseTeamsState } from './schemas.ts';
import { splitUsersIntoTeams } from './splitTeams.ts';
import {
  clearRoomTeams,
  saveRoomTeams,
  toTeamsAppError,
} from './teamsService.ts';
import type { UseTeamsOptions, UseTeamsResult } from './types.ts';

export function useTeams({
  room,
  isHost,
  onlineUsers,
  onMutated,
  onRefreshRoom,
}: UseTeamsOptions): UseTeamsResult {
  const [isSaving, setIsSaving] = useState(false);
  const [mutationError, setMutationError] = useState<AppError | null>(null);
  const inFlightRef = useRef(false);

  const parsedTeams = useMemo(
    () => parseTeamsState(room?.teams ?? null),
    [room?.teams],
  );

  const splitAndSaveTeams = useCallback(
    async (teamCount: number): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      if (!room || !isHost) {
        setMutationError({
          title: 'Không có quyền chia team',
          message: 'Chỉ chủ phòng mới có quyền chia team cho phòng.',
          actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác chia team.',
        });
        return false;
      }

      const splitResult = splitUsersIntoTeams(onlineUsers, teamCount);
      if (!splitResult.ok) {
        setMutationError({
          title: 'Không thể chia team',
          message: splitResult.message,
          actionHint:
            'Đợi thêm người vào phòng hoặc chọn số lượng team nhỏ hơn.',
        });
        return false;
      }

      inFlightRef.current = true;
      setIsSaving(true);
      setMutationError(null);

      try {
        await saveRoomTeams(room.code, splitResult.data);
        await onRefreshRoom();
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toTeamsAppError(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsSaving(false);
      }
    },
    [isHost, onMutated, onRefreshRoom, onlineUsers, room],
  );

  const clearTeams = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) {
      return false;
    }

    if (!room || !isHost) {
      setMutationError({
        title: 'Không có quyền xóa kết quả',
        message: 'Chỉ chủ phòng mới có quyền xóa kết quả chia team.',
        actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác này.',
      });
      return false;
    }

    inFlightRef.current = true;
    setIsSaving(true);
    setMutationError(null);

    try {
      await clearRoomTeams(room.code);
      await onRefreshRoom();
      await onMutated();
      return true;
    } catch (err) {
      setMutationError(toTeamsAppError(err));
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
    parsedTeams,
    isSaving,
    mutationError,
    splitAndSaveTeams,
    clearTeams,
    clearMutationError,
  };
}
