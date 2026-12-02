import type { AppError } from '../../lib/errors.ts';
import type { RandomOptions } from '../../lib/random.ts';
import type { Room, SupportedGameId } from '../room/types.ts';

export type CS2Side = 'CT' | 'T';
export type CS2ItemSide = 'CT' | 'T' | 'CT/T';

export type GameItemTier =
  | 'tier3'
  | 'starter'
  | 'elixir'
  | 'jungle'
  | 'support-quest'
  | 'boots'
  | 'legendary';

export interface GameCharacter {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly secondaryRoles?: readonly string[];
  readonly side?: CS2Side;
  readonly note?: string;
}

export interface GameItem {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly side?: CS2ItemSide;
  readonly cost?: number;
  readonly tier?: GameItemTier;
  readonly note?: string;
}

export interface GameMap {
  readonly id: string;
  readonly name: string;
  readonly pool: 'Active Duty' | 'Reserve';
  readonly note?: string;
}

export interface GameCatalog {
  readonly gameId: SupportedGameId;
  readonly gameName: string;
  readonly characterTerm: string;
  readonly itemTerm: string;
  readonly characters: readonly GameCharacter[];
  readonly items: readonly GameItem[];
  readonly maps?: readonly GameMap[];
}

export type GameRandomMode = 'both' | 'character' | 'items';

export interface GameRandomPickedCharacter {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly side?: CS2Side;
}

export interface GameRandomPickedItem {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly side?: CS2ItemSide;
}

export interface GameRandomResult {
  readonly version: 1;
  readonly kind: 'game_random';
  readonly gameId: SupportedGameId;
  readonly mode: GameRandomMode;
  readonly character: GameRandomPickedCharacter | null;
  readonly items: readonly GameRandomPickedItem[];
  readonly mapName: string | null;
  readonly createdAt: string;
}

export type ParsedRoomGameRandomResult =
  | { readonly status: 'empty'; readonly data: null }
  | { readonly status: 'other_feature'; readonly data: null }
  | { readonly status: 'malformed'; readonly data: null }
  | { readonly status: 'ok'; readonly data: GameRandomResult };

export interface PaginationResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface RandomizeGamePickInput {
  readonly catalog: GameCatalog;
  readonly mode: GameRandomMode;
  readonly roleFilter?: string;
  readonly categoryFilter?: string;
  readonly searchQuery?: string;
  readonly itemCount?: number;
  readonly includeMap?: boolean;
  readonly now?: () => string;
  readonly randomOptions?: RandomOptions;
}

export type RandomizeGamePickResult =
  | { readonly ok: true; readonly data: GameRandomResult }
  | { readonly ok: false; readonly message: string };

export interface RandomizeGameRequest {
  readonly gameId: SupportedGameId;
  readonly mode: GameRandomMode;
  readonly roleFilter?: string;
  readonly categoryFilter?: string;
  readonly searchQuery?: string;
  readonly itemCount?: number;
  readonly includeMap?: boolean;
}

export interface UseGameDataOptions {
  readonly room: Room | null;
  readonly isHost: boolean;
  readonly onMutated: () => Promise<void> | void;
  readonly onRefreshRoom: () => Promise<void>;
}

export interface UseGameDataResult {
  readonly parsedRoomRandom: ParsedRoomGameRandomResult;
  readonly localRandom: GameRandomResult | null;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly randomizeRoom: (input: RandomizeGameRequest) => Promise<boolean>;
  readonly randomizeLocal: (input: RandomizeGameRequest) => boolean;
  readonly clearRoomRandom: () => Promise<boolean>;
  readonly clearLocalRandom: () => void;
  readonly clearMutationError: () => void;
}
