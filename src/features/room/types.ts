import type { Json } from '../../lib/database.types.ts';
import type { AppError } from '../../lib/errors.ts';

export type SupportedGameId = 'lien-quan' | 'lmht' | 'valorant' | 'cs2';

export interface GameOption {
  readonly id: SupportedGameId;
  readonly label: string;
  readonly description: string;
}

export interface Room {
  readonly code: string;
  readonly host: string;
  readonly game: string;
  readonly teams: Json | null;
  readonly bracket: Json | null;
  readonly last: Json | null;
  readonly createdAt: string;
}

export interface OnlineUser {
  readonly userId: string;
  readonly nickname: string;
  readonly joinedAt: string;
  readonly isHost: boolean;
  readonly isSelf: boolean;
}

export type RoomConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface UseRoomResult {
  readonly room: Room | null;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  readonly onlineUsers: readonly OnlineUser[];
  readonly connectionStatus: RoomConnectionStatus;
  readonly refreshRevision: number;
  readonly broadcastRefresh: () => Promise<void>;
  readonly refreshRoom: () => Promise<void>;
}
