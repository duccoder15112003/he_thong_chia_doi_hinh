import { pickRandomItem, shuffleArray } from '../../lib/random.ts';
import type { SupportedGameId } from '../room/types.ts';
import {
  GAME_RANDOM_MAX_ITEMS,
  GAME_RANDOM_MIN_ITEMS,
  sanitizeGameDataText,
} from './schemas.ts';
import type {
  GameCatalog,
  GameCharacter,
  GameItem,
  GameMap,
  GameRandomPickedCharacter,
  GameRandomPickedItem,
  GameRandomResult,
  PaginationResult,
  RandomizeGamePickInput,
  RandomizeGamePickResult,
} from './types.ts';

export const DEFAULT_CATALOG_PAGE_SIZE = 24;

export function normalizeSearchText(raw: string): string {
  const clean = sanitizeGameDataText(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
  return clean;
}

export function getCharacterRoles(
  characters: readonly GameCharacter[],
): readonly string[] {
  const seen = new Set<string>();
  const roles: string[] = [];
  for (const character of characters) {
    if (!seen.has(character.role)) {
      seen.add(character.role);
      roles.push(character.role);
    }
  }
  return roles;
}

export function getItemCategories(
  items: readonly GameItem[],
): readonly string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const item of items) {
    if (!seen.has(item.category)) {
      seen.add(item.category);
      categories.push(item.category);
    }
  }
  return categories;
}

export interface CharacterFilterOptions {
  readonly query?: string;
  readonly role?: string;
}

export function filterCharacters(
  characters: readonly GameCharacter[],
  options?: CharacterFilterOptions,
): readonly GameCharacter[] {
  const normalizedRole = options?.role ? sanitizeGameDataText(options.role) : '';
  const hasRoleFilter = normalizedRole.length > 0 && normalizedRole !== 'all';
  const normalizedQuery = options?.query
    ? normalizeSearchText(options.query)
    : '';

  return characters.filter((character) => {
    if (hasRoleFilter) {
      const matchesPrimary = character.role === normalizedRole;
      const matchesSecondary =
        character.secondaryRoles?.includes(normalizedRole) ?? false;
      if (!matchesPrimary && !matchesSecondary) {
        return false;
      }
    }

    if (normalizedQuery.length > 0) {
      const haystacks = [
        character.name,
        character.role,
        ...(character.secondaryRoles ?? []),
        ...(character.note ? [character.note] : []),
      ];
      const matchesQuery = haystacks.some((field) =>
        normalizeSearchText(field).includes(normalizedQuery),
      );
      if (!matchesQuery) {
        return false;
      }
    }

    return true;
  });
}

export interface ItemFilterOptions {
  readonly query?: string;
  readonly category?: string;
  readonly side?: 'CT' | 'T';
}

export function filterItems(
  items: readonly GameItem[],
  options?: ItemFilterOptions,
): readonly GameItem[] {
  const normalizedCategory = options?.category
    ? sanitizeGameDataText(options.category)
    : '';
  const hasCategoryFilter =
    normalizedCategory.length > 0 && normalizedCategory !== 'all';
  const normalizedQuery = options?.query
    ? normalizeSearchText(options.query)
    : '';
  const sideFilter = options?.side;

  return items.filter((item) => {
    if (hasCategoryFilter && item.category !== normalizedCategory) {
      return false;
    }

    if (sideFilter && item.side && item.side !== 'CT/T' && item.side !== sideFilter) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const haystacks = [
        item.name,
        item.category,
        ...(item.side ? [item.side] : []),
        ...(item.note ? [item.note] : []),
      ];
      const matchesQuery = haystacks.some((field) =>
        normalizeSearchText(field).includes(normalizedQuery),
      );
      if (!matchesQuery) {
        return false;
      }
    }

    return true;
  });
}

export function filterMaps(
  maps: readonly GameMap[],
  query?: string,
): readonly GameMap[] {
  const normalizedQuery = query ? normalizeSearchText(query) : '';
  if (normalizedQuery.length === 0) {
    return maps;
  }

  return maps.filter((map) => {
    const haystacks = [
      map.name,
      map.pool,
      ...(map.note ? [map.note] : []),
    ];
    return haystacks.some((field) =>
      normalizeSearchText(field).includes(normalizedQuery),
    );
  });
}

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number = DEFAULT_CATALOG_PAGE_SIZE,
): PaginationResult<T> {
  const safePageSize =
    Number.isInteger(pageSize) && pageSize >= 1
      ? pageSize
      : DEFAULT_CATALOG_PAGE_SIZE;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage = Number.isFinite(page) ? Math.floor(page) : 1;
  const safePage = Math.min(Math.max(1, rawPage), totalPages);
  const startIndex = (safePage - 1) * safePageSize;

  return {
    items: items.slice(startIndex, startIndex + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
  };
}

export function getDefaultRandomItemCount(gameId: SupportedGameId): number {
  if (gameId === 'lien-quan' || gameId === 'lmht') {
    return GAME_RANDOM_MAX_ITEMS;
  }
  return 2;
}

function clampItemCount(requested: number): number {
  if (!Number.isFinite(requested)) {
    return GAME_RANDOM_MIN_ITEMS;
  }
  return Math.min(
    GAME_RANDOM_MAX_ITEMS,
    Math.max(GAME_RANDOM_MIN_ITEMS, Math.floor(requested)),
  );
}

function toPickedCharacter(
  character: GameCharacter,
): GameRandomPickedCharacter {
  return character.side !== undefined
    ? {
        id: character.id,
        name: character.name,
        role: character.role,
        side: character.side,
      }
    : {
        id: character.id,
        name: character.name,
        role: character.role,
      };
}

function toPickedItem(item: GameItem): GameRandomPickedItem {
  return item.side !== undefined
    ? {
        id: item.id,
        name: item.name,
        category: item.category,
        side: item.side,
      }
    : {
        id: item.id,
        name: item.name,
        category: item.category,
      };
}

function pickUniqueItems(
  candidates: readonly GameItem[],
  requestedCount: number,
  randomOptions: RandomizeGamePickInput['randomOptions'],
): readonly GameRandomPickedItem[] {
  const targetCount = Math.min(clampItemCount(requestedCount), candidates.length);
  if (targetCount === 0) {
    return [];
  }
  if (targetCount === 1) {
    return [toPickedItem(pickRandomItem(candidates, randomOptions))];
  }
  return shuffleArray(candidates, randomOptions)
    .slice(0, targetCount)
    .map(toPickedItem);
}

function resolveItemPoolForBoth(
  catalog: GameCatalog,
  itemCandidates: readonly GameItem[],
  pickedCharacter: GameRandomPickedCharacter,
): readonly GameItem[] {
  if (catalog.gameId === 'cs2' && pickedCharacter.side) {
    const sideCompatible = itemCandidates.filter(
      (item) =>
        !item.side || item.side === 'CT/T' || item.side === pickedCharacter.side,
    );
    if (sideCompatible.length > 0) {
      return sideCompatible;
    }
  }
  return itemCandidates;
}

export function randomizeGamePick({
  catalog,
  mode,
  roleFilter,
  categoryFilter,
  searchQuery,
  itemCount,
  includeMap = false,
  now = () => new Date().toISOString(),
  randomOptions,
}: RandomizeGamePickInput): RandomizeGamePickResult {
  const characterCandidates = filterCharacters(catalog.characters, {
    role: roleFilter,
    query: searchQuery,
  });
  const itemCandidates = filterItems(catalog.items, {
    category: categoryFilter,
    query: searchQuery,
  });

  if (
    (mode === 'character' || mode === 'both') &&
    characterCandidates.length === 0
  ) {
    return {
      ok: false,
      message: `Không có ${catalog.characterTerm.toLowerCase()} nào khớp bộ lọc hiện tại để random.`,
    };
  }

  if ((mode === 'items' || mode === 'both') && itemCandidates.length === 0) {
    return {
      ok: false,
      message: `Không có ${catalog.itemTerm.toLowerCase()} nào khớp bộ lọc hiện tại để random.`,
    };
  }

  const resolvedItemCount =
    itemCount ?? getDefaultRandomItemCount(catalog.gameId);

  let pickedCharacter: GameRandomPickedCharacter | null = null;
  if (mode === 'character' || mode === 'both') {
    pickedCharacter = toPickedCharacter(
      pickRandomItem(characterCandidates, randomOptions),
    );
  }

  let pickedItems: readonly GameRandomPickedItem[] = [];
  if (mode === 'items') {
    pickedItems = pickUniqueItems(
      itemCandidates,
      resolvedItemCount,
      randomOptions,
    );
  } else if (mode === 'both' && pickedCharacter !== null) {
    const eligibleItems = resolveItemPoolForBoth(
      catalog,
      itemCandidates,
      pickedCharacter,
    );
    pickedItems = pickUniqueItems(
      eligibleItems,
      resolvedItemCount,
      randomOptions,
    );
  }

  const pickedMapName =
    includeMap && catalog.maps && catalog.maps.length > 0
      ? pickRandomItem(catalog.maps, randomOptions).name
      : null;

  const result: GameRandomResult = {
    version: 1,
    kind: 'game_random',
    gameId: catalog.gameId,
    mode,
    character: pickedCharacter,
    items: pickedItems,
    mapName: pickedMapName,
    createdAt: now(),
  };

  return {
    ok: true,
    data: result,
  };
}
