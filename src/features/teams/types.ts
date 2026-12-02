import type { AppError } from '../../lib/errors.ts';
import type { OnlineUser, Room } from '../room/types.ts';

export interface TeamMember {
  readonly userId: string;
  readonly nickname: string;
}

export interface Team {
  readonly id: string;
  readonly name: string;
  readonly members: readonly TeamMember[];
}

export interface TeamsState {
  readonly version: 1;
  readonly teamCount: number;
  readonly createdAt: string;
  readonly teams: readonly Team[];
}

export type TeamSplitResult =
  | { readonly ok: true; readonly data: TeamsState }
  | { readonly ok: false; readonly message: string };

export type ParsedTeamsStateResult =
  | { readonly status: 'empty'; readonly data: null }
  | { readonly status: 'ok'; readonly data: TeamsState }
  | { readonly status: 'malformed'; readonly data: null };

export interface UseTeamsOptions {
  readonly room: Room | null;
  readonly isHost: boolean;
  readonly onlineUsers: readonly OnlineUser[];
  readonly onMutated: () => Promise<void>;
  readonly onRefreshRoom: () => Promise<void>;
}

export interface UseTeamsResult {
  readonly parsedTeams: ParsedTeamsStateResult;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly splitAndSaveTeams: (teamCount: number) => Promise<boolean>;
  readonly clearTeams: () => Promise<boolean>;
  readonly clearMutationError: () => void;
}
