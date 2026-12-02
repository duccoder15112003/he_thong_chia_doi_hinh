import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import { getGameCatalog } from './data/index.ts';
import { randomizeGamePick } from './gameDataEngine.ts';
import {
  clearRoomGameRandom,
  saveRoomGameRandom,
  toGameDataAppError,
} from './gameDataService.ts';
import { parseRoomLastGameRandom } from './schemas.ts';
import type {
  GameRandomResult,
  RandomizeGameRequest,
  UseGameDataOptions,
  UseGameDataResult,
} from './types.ts';

export function useGameData({
  room,
  isHost,
  onMutated,
  onRefreshRoom,
}: UseGameDataOptions): UseGameDataResult {
  const [localRandom, setLocalRandom] = useState<GameRandomResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [mutationError, setMutationError] = useState<AppError | null>(null);
  const inFlightRef = useRef(false);

  const parsedRoomRandom = useMemo(
    () => parseRoomLastGameRandom(room?.last ?? null),
    [room?.last],
  );

  const randomizeRoom = useCallback(
    async (request: RandomizeGameRequest): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      if (!room || !isHost) {
        setMutationError({
          title: 'Không có quyền công bố kết quả',
          message:
            'Chỉ chủ phòng mới có quyền random cho cả phòng. Bạn vẫn có thể dùng nút Random cục bộ.',
          actionHint: 'Dùng nút Random cục bộ hoặc nhờ chủ phòng thực hiện.',
        });
        return false;
      }

      const catalog = getGameCatalog(request.gameId);
      const picked = randomizeGamePick({
        catalog,
        mode: request.mode,
        roleFilter: request.roleFilter,
        categoryFilter: request.categoryFilter,
        searchQuery: request.searchQuery,
        itemCount: request.itemCount,
        includeMap: request.includeMap,
      });

      if (!picked.ok) {
        setMutationError({
          title: 'Không thể random theo bộ lọc hiện tại',
          message: picked.message,
          actionHint: 'Hãy xóa bớt từ khóa tìm kiếm hoặc chọn lại bộ lọc.',
        });
        return false;
      }

      inFlightRef.current = true;
      setIsSaving(true);
      setMutationError(null);

      try {
        await saveRoomGameRandom(room.code, picked.data);
        await onRefreshRoom();
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toGameDataAppError(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsSaving(false);
      }
    },
    [isHost, onMutated, onRefreshRoom, room],
  );

  const randomizeLocal = useCallback(
    (request: RandomizeGameRequest): boolean => {
      const catalog = getGameCatalog(request.gameId);
      const picked = randomizeGamePick({
        catalog,
        mode: request.mode,
        roleFilter: request.roleFilter,
        categoryFilter: request.categoryFilter,
        searchQuery: request.searchQuery,
        itemCount: request.itemCount,
        includeMap: request.includeMap,
      });

      if (!picked.ok) {
        setMutationError({
          title: 'Không thể random theo bộ lọc hiện tại',
          message: picked.message,
          actionHint: 'Hãy xóa bớt từ khóa tìm kiếm hoặc chọn lại bộ lọc.',
        });
        return false;
      }

      setMutationError(null);
      setLocalRandom(picked.data);
      return true;
    },
    [],
  );

  const clearRoomRandom = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) {
      return false;
    }

    if (!room || !isHost) {
      setMutationError({
        title: 'Không có quyền xóa kết quả phòng',
        message: 'Chỉ chủ phòng mới có quyền xóa kết quả random của phòng.',
        actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác này.',
      });
      return false;
    }

    // Never wipe another feature's payload in rooms.last (e.g. draw_one / draw_order).
    if (
      parsedRoomRandom.status !== 'ok' &&
      parsedRoomRandom.status !== 'malformed'
    ) {
      return false;
    }

    inFlightRef.current = true;
    setIsSaving(true);
    setMutationError(null);

    try {
      await clearRoomGameRandom(room.code);
      await onRefreshRoom();
      await onMutated();
      return true;
    } catch (err) {
      setMutationError(toGameDataAppError(err));
      return false;
    } finally {
      inFlightRef.current = false;
      setIsSaving(false);
    }
  }, [isHost, onMutated, onRefreshRoom, parsedRoomRandom.status, room]);

  const clearLocalRandom = useCallback(() => {
    setLocalRandom(null);
  }, []);

  const clearMutationError = useCallback(() => {
    setMutationError(null);
  }, []);

  return {
    parsedRoomRandom,
    localRandom,
    isSaving,
    mutationError,
    randomizeRoom,
    randomizeLocal,
    clearRoomRandom,
    clearLocalRandom,
    clearMutationError,
  };
}
