import type { AppError } from '../../lib/errors.ts';

export interface VoteSlot {
  readonly id: string;
  readonly room: string;
  readonly label: string;
  readonly n: number;
  readonly createdAt: string;
  readonly votedByMe: boolean;
}

export interface VoteProgressSummary {
  readonly maxVotes: number;
  readonly totalVotes: number;
  readonly slotCount: number;
  readonly maxSlots: number;
  readonly remainingSlots: number;
  readonly leadingSlotIds: readonly string[];
}

export interface ToggleVoteResult {
  readonly slotId: string;
  readonly votedByMe: boolean;
  readonly changed: boolean;
}

export interface UseVoteOptions {
  readonly roomCode: string;
  readonly refreshRevision: number;
  readonly onMutated: () => Promise<void>;
}

export interface UseVoteResult {
  readonly slots: readonly VoteSlot[];
  readonly isLoading: boolean;
  readonly error: AppError | null;
  readonly mutationError: AppError | null;
  readonly isAddingSlot: boolean;
  readonly mutatingSlotIds: ReadonlySet<string>;
  readonly deletingSlotId: string | null;
  readonly addSlot: (rawLabel: string) => Promise<boolean>;
  readonly toggleVote: (slotId: string) => Promise<void>;
  readonly deleteSlot: (slotId: string) => Promise<boolean>;
  readonly retry: () => Promise<void>;
  readonly clearMutationError: () => void;
}
