import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import { runDraw, toRoomDrawEntries } from './drawEngine.ts';
import {
  clearRoomLast,
  saveRoomDrawResult,
  toDrawAppError,
} from './drawService.ts';
import { parseCustomDrawList, parseRoomLastDraw } from './schemas.ts';
import type {
  DrawEntry,
  RunRoomDrawInput,
  UseDrawOptions,
  UseDrawResult,
} from './types.ts';

export function useDraw({
  room,
  isHost,
  onlineUsers,
  onMutated,
  onRefreshRoom,
}: UseDrawOptions): UseDrawResult {
  const [isSaving, setIsSaving] = useState(false);
  const [mutationError, setMutationError] = useState<AppError | null>(null);
  const inFlightRef = useRef(false);

  const parsedLastDraw = useMemo(
    () => parseRoomLastDraw(room?.last ?? null),
    [room?.last],
  );

  const runRoomDraw = useCallback(
    async ({
      mode,
      source,
      customText,
      deduplicate,
    }: RunRoomDrawInput): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      if (!room || !isHost) {
        setMutationError({
          title: 'Không có quyền bốc thăm',
          message: 'Chỉ chủ phòng mới có quyền bốc thăm cho phòng.',
          actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác bốc thăm.',
        });
        return false;
      }

      let entries: readonly DrawEntry[];
      if (source === 'room') {
        entries = toRoomDrawEntries(onlineUsers);
      } else {
        const parsedCustom = parseCustomDrawList(customText, { deduplicate });
        if (!parsedCustom.ok) {
          setMutationError({
            title: 'Danh sách tự nhập chưa hợp lệ',
            message: parsedCustom.message,
            actionHint: 'Kiểm tra lại các dòng đã nhập rồi thử lại.',
          });
          return false;
        }
        entries = parsedCustom.items;
      }

      const drawResult = runDraw({ mode, source, entries });
      if (!drawResult.ok) {
        setMutationError({
          title: 'Không thể bốc thăm',
          message: drawResult.message,
          actionHint:
            source === 'room'
              ? 'Đợi thêm người vào phòng hoặc chuyển sang Danh sách tự nhập.'
              : 'Nhập thêm mục hợp lệ rồi thử lại.',
        });
        return false;
      }

      inFlightRef.current = true;
      setIsSaving(true);
      setMutationError(null);

      try {
        await saveRoomDrawResult(room.code, drawResult.data);
        await onRefreshRoom();
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toDrawAppError(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsSaving(false);
      }
    },
    [isHost, onMutated, onRefreshRoom, onlineUsers, room],
  );

  const clearDraw = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) {
      return false;
    }

    if (!room || !isHost) {
      setMutationError({
        title: 'Không có quyền xóa kết quả',
        message: 'Chỉ chủ phòng mới có quyền xóa kết quả bốc thăm.',
        actionHint: 'Hãy nhờ chủ phòng thực hiện thao tác này.',
      });
      return false;
    }

    inFlightRef.current = true;
    setIsSaving(true);
    setMutationError(null);

    try {
      await clearRoomLast(room.code);
      await onRefreshRoom();
      await onMutated();
      return true;
    } catch (err) {
      setMutationError(toDrawAppError(err));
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
    parsedLastDraw,
    isSaving,
    mutationError,
    runRoomDraw,
    clearDraw,
    clearMutationError,
  };
}
