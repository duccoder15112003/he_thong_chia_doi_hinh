import type { AppError } from '../../lib/errors.ts';
import type { OnlineUser, Room } from '../room/types.ts';
import type { ParsedTeamsStateResult } from '../teams/types.ts';

export type BracketMode = 'teams' | 'online';
export type MatchSlotSide = 'A' | 'B';

export interface BracketParticipant {
  readonly id: string;
  readonly label: string;
}

export interface BracketMatch {
  readonly id: string;
  readonly roundIndex: number;
  readonly matchIndex: number;
  readonly participantA: BracketParticipant | null;
  readonly participantB: BracketParticipant | null;
  readonly isBye: boolean;
  readonly winnerId: string | null;
}

export interface BracketRound {
  readonly roundIndex: number;
  readonly name: string;
  readonly matches: readonly BracketMatch[];
}

export interface BracketState {
  readonly version: 1;
  readonly mode: BracketMode;
  readonly bracketSize: number;
  readonly participantCount: number;
  readonly byeCount: number;
  readonly rounds: readonly BracketRound[];
  readonly champion: BracketParticipant | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type BracketOperationResult =
  | { readonly ok: true; readonly data: BracketState }
  | { readonly ok: false; readonly message: string };

export type ParsedBracketStateResult =
  | { readonly status: 'empty'; readonly data: null }
  | { readonly status: 'ok'; readonly data: BracketState }
  | { readonly status: 'malformed'; readonly data: null };

export type BracketMatchStatus = 'bye' | 'pending' | 'ready' | 'completed';

export interface UseBracketOptions {
  readonly room: Room | null;
  readonly isHost: boolean;
  readonly onlineUsers: readonly OnlineUser[];
  readonly parsedTeams: ParsedTeamsStateResult;
  readonly onMutated: () => Promise<void>;
  readonly onRefreshRoom: () => Promise<void>;
}

export interface UseBracketResult {
  readonly parsedBracket: ParsedBracketStateResult;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly generateBracket: (mode: BracketMode) => Promise<boolean>;
  readonly toggleWinner: (
    matchId: string,
    participantId: string,
  ) => Promise<boolean>;
  readonly clearBracket: () => Promise<boolean>;
  readonly clearMutationError: () => void;
}
