import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import type { AuthUser } from '../auth/types.ts';
import {
  mapPresenceStateToUsers,
  type PresenceTrackPayload,
  type RawPresenceState,
} from './presence.ts';
import { fetchRoom, toRoomAppError } from './roomService.ts';
import type { Room, RoomConnectionStatus, UseRoomResult } from './types.ts';

const RECONNECT_DELAY_MS = 1500;
const pendingChannelRemovals = new Map<string, Promise<unknown>>();

const INVALID_ROOM_ERROR: AppError = {
  title: 'Mã phòng không hợp lệ',
  message:
    'Mã phòng phải gồm đúng 6 ký tự chữ và số (không bao gồm 0, O, 1, I, L).',
  actionHint: 'Kiểm tra lại đường dẫn lời mời hoặc quay về trang chủ.',
};

function getInitialConnectionStatus(isValidCode: boolean): RoomConnectionStatus {
  if (!isValidCode) {
    return 'error';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'reconnecting';
  }
  return 'connecting';
}

export function useRoom(code: string, user: AuthUser): UseRoomResult {
  const normalizedCode = normalizeRoomCode(code);
  const isCodeValid = isValidRoomCode(normalizedCode);
  const topic = `r:${normalizedCode}`;

  const [room, setRoom] = useState<Room | null>(null);
  const [isLoading, setIsLoading] = useState(isCodeValid);
  const [error, setError] = useState<AppError | null>(
    isCodeValid ? null : INVALID_ROOM_ERROR,
  );
  const [presenceState, setPresenceState] = useState<RawPresenceState>({});
  const [connectionStatus, setConnectionStatus] =
    useState<RoomConnectionStatus>(() =>
      getInitialConnectionStatus(isCodeValid),
    );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [refreshRevision, setRefreshRevision] = useState(0);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const fetchVersionRef = useRef(0);
  const needsResyncOnSubscribeRef = useRef(
    isCodeValid &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false,
  );
  const joinedAtRef = useRef<string | null>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const reloadRoom = useCallback(
    async (showLoadingSpinner: boolean): Promise<Room | null> => {
      const currentVersion = ++fetchVersionRef.current;

      if (!isValidRoomCode(normalizedCode)) {
        setRoom(null);
        setIsLoading(false);
        setConnectionStatus('error');
        setError(INVALID_ROOM_ERROR);
        return null;
      }

      if (showLoadingSpinner) {
        setIsLoading(true);
      }

      try {
        const fetchedRoom = await fetchRoom(normalizedCode);
        if (currentVersion !== fetchVersionRef.current) {
          return null;
        }
        setRoom(fetchedRoom);
        setError(null);
        return fetchedRoom;
      } catch (err) {
        if (currentVersion !== fetchVersionRef.current) {
          return null;
        }
        setError(toRoomAppError(err));
        return roomRef.current;
      } finally {
        if (currentVersion === fetchVersionRef.current) {
          setIsLoading(false);
        }
      }
    },
    [normalizedCode],
  );

  useEffect(() => {
    if (!isCodeValid) {
      return;
    }

    let isDisposed = false;
    let closedTimerId: number | null = null;
    if (!joinedAtRef.current) {
      joinedAtRef.current = new Date().toISOString();
    }

    const scheduleReconnect = () => {
      if (
        isDisposed ||
        closedTimerId !== null ||
        typeof window === 'undefined'
      ) {
        return;
      }
      closedTimerId = window.setTimeout(() => {
        closedTimerId = null;
        if (!isDisposed) {
          setReconnectAttempt((prev) => prev + 1);
        }
      }, RECONNECT_DELAY_MS);
    };

    const connectChannel = async () => {
      const loadedRoom = await reloadRoom(roomRef.current === null);
      if (isDisposed || !loadedRoom) {
        return;
      }

      const pendingRemoval = pendingChannelRemovals.get(topic);
      if (pendingRemoval) {
        await pendingRemoval;
      }

      if (isDisposed) {
        return;
      }

      const supabase = getSupabaseClient();
      const channel = supabase.channel(topic, {
        config: {
          broadcast: { self: true },
          presence: { key: user.id },
        },
      });
      channelRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          if (!isDisposed) {
            setPresenceState({ ...channel.presenceState() });
          }
        })
        .on('broadcast', { event: 'refresh' }, () => {
          if (!isDisposed) {
            void reloadRoom(false);
            setRefreshRevision((prev) => prev + 1);
          }
        })
        .subscribe((status) => {
          if (isDisposed) {
            return;
          }

          if (status === 'SUBSCRIBED') {
            setConnectionStatus('connected');
            const payload: PresenceTrackPayload = {
              nickname: user.nickname,
              joinedAt: joinedAtRef.current ?? new Date().toISOString(),
            };
            void channel.track(payload);

            if (needsResyncOnSubscribeRef.current) {
              needsResyncOnSubscribeRef.current = false;
              void reloadRoom(false);
              setRefreshRevision((prev) => prev + 1);
            }
            return;
          }

          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            needsResyncOnSubscribeRef.current = true;
            setConnectionStatus('reconnecting');
            return;
          }

          if (status === 'CLOSED') {
            needsResyncOnSubscribeRef.current = true;
            setConnectionStatus('reconnecting');
            scheduleReconnect();
          }
        });
    };

    const handleOffline = () => {
      if (isDisposed) {
        return;
      }
      needsResyncOnSubscribeRef.current = true;
      setConnectionStatus('reconnecting');
    };

    const handleOnline = () => {
      if (isDisposed) {
        return;
      }
      void reloadRoom(false);
      setRefreshRevision((prev) => prev + 1);
      const realtime = getSupabaseClient().realtime;
      if (realtime.isConnected()) {
        if (channelRef.current?.state === 'joined') {
          needsResyncOnSubscribeRef.current = false;
          setConnectionStatus('connected');
        }
      } else if (!realtime.isConnecting()) {
        realtime.connect();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('offline', handleOffline);
      window.addEventListener('online', handleOnline);
    }

    void connectChannel();

    return () => {
      isDisposed = true;
      if (closedTimerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(closedTimerId);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('online', handleOnline);
      }

      const activeChannel = channelRef.current;
      channelRef.current = null;
      if (activeChannel) {
        const removalPromise = getSupabaseClient()
          .removeChannel(activeChannel)
          .finally(() => {
            if (pendingChannelRemovals.get(topic) === removalPromise) {
              pendingChannelRemovals.delete(topic);
            }
          });
        pendingChannelRemovals.set(topic, removalPromise);
      }
    };
  }, [
    isCodeValid,
    reconnectAttempt,
    reloadRoom,
    topic,
    user.id,
    user.nickname,
  ]);

  const onlineUsers = useMemo(
    () => mapPresenceStateToUsers(presenceState, room?.host ?? '', user.id),
    [presenceState, room?.host, user.id],
  );

  const broadcastRefresh = useCallback(async () => {
    const channel = channelRef.current;
    if (channel && channel.state === 'joined') {
      const status = await channel.send({
        type: 'broadcast',
        event: 'refresh',
        payload: {
          by: user.id,
          at: new Date().toISOString(),
        },
      });
      if (status === 'ok') {
        return;
      }
    }

    await reloadRoom(false);
    setRefreshRevision((prev) => prev + 1);
  }, [reloadRoom, user.id]);

  const refreshRoom = useCallback(async () => {
    if (!channelRef.current && isCodeValid) {
      setReconnectAttempt((prev) => prev + 1);
      return;
    }

    await reloadRoom(roomRef.current === null);
    setRefreshRevision((prev) => prev + 1);
  }, [isCodeValid, reloadRoom]);

  return {
    room,
    isLoading,
    error,
    onlineUsers,
    connectionStatus,
    refreshRevision,
    broadcastRefresh,
    refreshRoom,
  };
}
