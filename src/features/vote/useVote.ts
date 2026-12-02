import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppError } from '../../lib/errors.ts';
import { isValidRoomCode, normalizeRoomCode } from '../../lib/router.ts';
import type { UseVoteOptions, UseVoteResult, VoteSlot } from './types.ts';
import {
  addSlot as addSlotInDb,
  castVote,
  deleteSlot as deleteSlotInDb,
  fetchRoomVotesState,
  removeVote,
  toVoteAppError,
} from './voteService.ts';

interface VoteFetchState {
  readonly roomCode: string;
  readonly slots: readonly VoteSlot[];
  readonly error: AppError | null;
}

export function useVote({
  roomCode,
  refreshRevision,
  onMutated,
}: UseVoteOptions): UseVoteResult {
  const normalizedCode = normalizeRoomCode(roomCode);
  const isCodeValid = isValidRoomCode(normalizedCode);

  const [fetchState, setFetchState] = useState<VoteFetchState>({
    roomCode: normalizedCode,
    slots: [],
    error: null,
  });
  const [isLoading, setIsLoading] = useState(isCodeValid);
  const [mutationError, setMutationError] = useState<AppError | null>(null);
  const [isAddingSlot, setIsAddingSlot] = useState(false);
  const [mutatingSlotIds, setMutatingSlotIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [deletingSlotId, setDeletingSlotId] = useState<string | null>(null);

  const slots = useMemo(
    () => (fetchState.roomCode === normalizedCode ? fetchState.slots : []),
    [fetchState.roomCode, fetchState.slots, normalizedCode],
  );
  const error = fetchState.roomCode === normalizedCode ? fetchState.error : null;

  const fetchVersionRef = useRef(0);
  const loadedRoomCodeRef = useRef<string | null>(null);
  const slotsRef = useRef<readonly VoteSlot[]>(slots);
  const isAddingRef = useRef(false);
  const inFlightVoteIdsRef = useRef(new Set<string>());
  const inFlightDeleteIdsRef = useRef(new Set<string>());

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  const loadVotesState = useCallback(
    async (showLoadingSpinner: boolean) => {
      const currentVersion = ++fetchVersionRef.current;

      if (!isCodeValid) {
        loadedRoomCodeRef.current = normalizedCode;
        slotsRef.current = [];
        setFetchState({ roomCode: normalizedCode, slots: [], error: null });
        setIsLoading(false);
        return;
      }

      if (showLoadingSpinner) {
        setIsLoading(true);
      }

      try {
        const fetchedSlots = await fetchRoomVotesState(normalizedCode);
        if (currentVersion !== fetchVersionRef.current) {
          return;
        }
        loadedRoomCodeRef.current = normalizedCode;
        slotsRef.current = fetchedSlots;
        setFetchState({
          roomCode: normalizedCode,
          slots: fetchedSlots,
          error: null,
        });
      } catch (err) {
        if (currentVersion !== fetchVersionRef.current) {
          return;
        }
        setFetchState((prev) => ({
          roomCode: normalizedCode,
          slots: prev.roomCode === normalizedCode ? prev.slots : [],
          error: toVoteAppError(err),
        }));
      } finally {
        if (currentVersion === fetchVersionRef.current) {
          setIsLoading(false);
        }
      }
    },
    [isCodeValid, normalizedCode],
  );

  useEffect(() => {
    const isInitialRoomLoad = loadedRoomCodeRef.current !== normalizedCode;
    if (isInitialRoomLoad) {
      slotsRef.current = [];
    }
    void loadVotesState(isInitialRoomLoad);
  }, [loadVotesState, normalizedCode, refreshRevision]);

  const addSlot = useCallback(
    async (rawLabel: string): Promise<boolean> => {
      if (isAddingRef.current) {
        return false;
      }

      isAddingRef.current = true;
      setIsAddingSlot(true);
      setMutationError(null);

      try {
        await addSlotInDb(normalizedCode, rawLabel, slotsRef.current.length);
        await loadVotesState(false);
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toVoteAppError(err));
        await loadVotesState(false);
        return false;
      } finally {
        isAddingRef.current = false;
        setIsAddingSlot(false);
      }
    },
    [loadVotesState, normalizedCode, onMutated],
  );

  const toggleVote = useCallback(
    async (slotId: string): Promise<void> => {
      if (inFlightVoteIdsRef.current.has(slotId)) {
        return;
      }

      const currentSlot = slotsRef.current.find((slot) => slot.id === slotId);
      const currentlyVoted = currentSlot?.votedByMe ?? false;

      inFlightVoteIdsRef.current.add(slotId);
      setMutatingSlotIds((prev) => new Set(prev).add(slotId));
      setMutationError(null);

      try {
        const result = currentlyVoted
          ? await removeVote(slotId)
          : await castVote(slotId);
        await loadVotesState(false);
        if (result.changed) {
          await onMutated();
        }
      } catch (err) {
        setMutationError(toVoteAppError(err));
        await loadVotesState(false);
      } finally {
        inFlightVoteIdsRef.current.delete(slotId);
        setMutatingSlotIds((prev) => {
          if (!prev.has(slotId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(slotId);
          return next;
        });
      }
    },
    [loadVotesState, onMutated],
  );

  const deleteSlot = useCallback(
    async (slotId: string): Promise<boolean> => {
      if (inFlightDeleteIdsRef.current.has(slotId)) {
        return false;
      }

      inFlightDeleteIdsRef.current.add(slotId);
      setDeletingSlotId(slotId);
      setMutationError(null);

      try {
        await deleteSlotInDb(slotId);
        await loadVotesState(false);
        await onMutated();
        return true;
      } catch (err) {
        setMutationError(toVoteAppError(err));
        await loadVotesState(false);
        return false;
      } finally {
        inFlightDeleteIdsRef.current.delete(slotId);
        setDeletingSlotId((prev) => (prev === slotId ? null : prev));
      }
    },
    [loadVotesState, onMutated],
  );

  const retry = useCallback(async () => {
    await loadVotesState(slotsRef.current.length === 0);
  }, [loadVotesState]);

  const clearMutationError = useCallback(() => {
    setMutationError(null);
  }, []);

  return {
    slots,
    isLoading,
    error,
    mutationError,
    isAddingSlot,
    mutatingSlotIds,
    deletingSlotId,
    addSlot,
    toggleVote,
    deleteSlot,
    retry,
    clearMutationError,
  };
}
