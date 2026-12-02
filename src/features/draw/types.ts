import type { AppError } from '../../lib/errors.ts';
import type { OnlineUser, Room } from '../room/types.ts';

export type DrawMode = 'draw_one' | 'shuffle_order';
export type DrawSource = 'room' | 'custom';

export interface DrawEntry {
  readonly id: string;
  readonly label: string;
}

export interface DrawOneResult {
  readonly version: 1;
  readonly kind: 'draw_one';
  readonly source: DrawSource;
  readonly winner: DrawEntry;
  readonly candidateCount: number;
  readonly createdAt: string;
}

export interface DrawOrderResult {
  readonly version: 1;
  readonly kind: 'draw_order';
  readonly source: DrawSource;
  readonly items: readonly DrawEntry[];
  readonly createdAt: string;
}

export type DrawResult = DrawOneResult | DrawOrderResult;

export type CustomListParseResult =
  | {
      readonly ok: true;
      readonly items: readonly DrawEntry[];
      readonly duplicateCount: number;
    }
  | { readonly ok: false; readonly message: string };

export type ExecuteDrawResult =
  | { readonly ok: true; readonly data: DrawResult }
  | { readonly ok: false; readonly message: string };

export type ParsedDrawLastResult =
  | { readonly status: 'empty'; readonly data: null }
  | { readonly status: 'other_feature'; readonly data: null }
  | { readonly status: 'ok'; readonly data: DrawResult }
  | { readonly status: 'malformed'; readonly data: null };

export interface RunRoomDrawInput {
  readonly mode: DrawMode;
  readonly source: DrawSource;
  readonly customText: string;
  readonly deduplicate: boolean;
}

export interface UseDrawOptions {
  readonly room: Room | null;
  readonly isHost: boolean;
  readonly onlineUsers: readonly OnlineUser[];
  readonly onMutated: () => Promise<void>;
  readonly onRefreshRoom: () => Promise<void>;
}

export interface UseDrawResult {
  readonly parsedLastDraw: ParsedDrawLastResult;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly runRoomDraw: (input: RunRoomDrawInput) => Promise<boolean>;
  readonly clearDraw: () => Promise<boolean>;
  readonly clearMutationError: () => void;
}
