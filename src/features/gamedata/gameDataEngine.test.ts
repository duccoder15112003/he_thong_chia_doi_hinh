import { describe, expect, it } from 'vitest';
import { CS2_MAPS } from './data/cs2.ts';
import { GAME_CATALOGS, getGameCatalog } from './data/index.ts';
import {
  filterCharacters,
  filterItems,
  filterMaps,
  getCharacterRoles,
  getDefaultRandomItemCount,
  getItemCategories,
  paginateItems,
  randomizeGamePick,
} from './gameDataEngine.ts';
import { parseRoomLastGameRandom } from './schemas.ts';
import type { GameMap } from './types.ts';

const LONE_SURROGATE_PATTERN =
  /(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/;

describe('gameData catalogs integrity', () => {
  it('contains exact verified counts and key current entries for all 4 games', () => {
    const lienQuan = getGameCatalog('lien-quan');
    expect(lienQuan.characters).toHaveLength(129);
    expect(lienQuan.items).toHaveLength(68);
    expect(lienQuan.characters.some((c) => c.name === 'Evita')).toBe(true);
    expect(lienQuan.characters.some((c) => c.name === 'Tamyn')).toBe(true);
    expect(lienQuan.characters.some((c) => c.name === 'Flowborn')).toBe(true);
    expect(lienQuan.characters.some((c) => c.name === 'Dyadia')).toBe(true);
    expect(lienQuan.characters.some((c) => c.name === 'Edras')).toBe(true);
    expect(lienQuan.items.some((i) => i.name === 'Chùy Băng Sương')).toBe(true);
    expect(lienQuan.items.some((i) => i.name === 'Rìu Hyoga')).toBe(false);

    const lmht = getGameCatalog('lmht');
    expect(lmht.characters).toHaveLength(173);
    expect(lmht.items).toHaveLength(140);
    for (const champ of [
      'Smolder',
      'Aurora',
      'Ambessa',
      'Mel',
      'Yunara',
      'Zaahen',
      'Locke',
    ]) {
      expect(lmht.characters.some((c) => c.name === champ)).toBe(true);
    }
    for (const addedItem of [
      'Actualizer',
      'Bandlepipes',
      'Bastionbreaker',
      'Diadem of Songs',
      'Dusk and Dawn',
      'Endless Hunger',
      'Fiendhunter Bolts',
      'Hexoptics C44',
      'Protoplasm Harness',
      'Whispering Circlet',
      'Hextech Gunblade',
      'Stormrazor',
    ]) {
      expect(lmht.items.some((i) => i.name === addedItem)).toBe(true);
    }
    for (const removedItem of [
      'Opportunity',
      'Aegis of the Legion',
      'Forever Forward',
      'Symbiotic Soles',
      'Synchronized Souls',
      'Vigilant Wardstone',
      'Watchful Wardstone',
    ]) {
      expect(lmht.items.some((i) => i.name === removedItem)).toBe(false);
    }

    const valorant = getGameCatalog('valorant');
    expect(valorant.characters).toHaveLength(30);
    expect(valorant.items).toHaveLength(23);
    expect(
      valorant.characters.filter((c) => c.role === 'Duelist'),
    ).toHaveLength(9);
    expect(
      valorant.characters.filter((c) => c.role === 'Controller'),
    ).toHaveLength(7);
    expect(
      valorant.characters.filter((c) => c.role === 'Initiator'),
    ).toHaveLength(7);
    expect(
      valorant.characters.filter((c) => c.role === 'Sentinel'),
    ).toHaveLength(7);
    for (const agent of ['Tejo', 'Waylay', 'Veto', 'Miks', 'Hush']) {
      expect(valorant.characters.some((c) => c.name === agent)).toBe(true);
    }
    for (const gear of ['Bandit', 'Outlaw', 'Regen Shield']) {
      expect(valorant.items.some((i) => i.name === gear)).toBe(true);
    }

    const cs2 = getGameCatalog('cs2');
    expect(cs2.characters).toHaveLength(11);
    expect(cs2.characters.filter((c) => c.side === 'CT')).toHaveLength(6);
    expect(cs2.characters.filter((c) => c.side === 'T')).toHaveLength(5);
    expect(cs2.items).toHaveLength(45);
    for (const gear of ['Zeus x27', 'Defuse Kit', 'C4 Explosive']) {
      expect(cs2.items.some((i) => i.name === gear)).toBe(true);
    }
    expect(CS2_MAPS).toHaveLength(12);
    expect(CS2_MAPS.filter((m) => m.pool === 'Active Duty')).toHaveLength(7);
    expect(CS2_MAPS.filter((m) => m.pool === 'Reserve')).toHaveLength(5);
  });

  it('has unique IDs, unique names, and valid non-empty strings across every catalog', () => {
    for (const catalog of Object.values(GAME_CATALOGS)) {
      const charIds = new Set<string>();
      const charNames = new Set<string>();
      for (const character of catalog.characters) {
        expect(character.id.trim().length).toBeGreaterThan(0);
        expect(character.name.trim().length).toBeGreaterThan(0);
        expect(character.role.trim().length).toBeGreaterThan(0);
        expect(character.name).not.toMatch(LONE_SURROGATE_PATTERN);
        expect(charIds.has(character.id)).toBe(false);
        expect(charNames.has(character.name)).toBe(false);
        charIds.add(character.id);
        charNames.add(character.name);
      }

      const itemIds = new Set<string>();
      const itemNames = new Set<string>();
      for (const item of catalog.items) {
        expect(item.id.trim().length).toBeGreaterThan(0);
        expect(item.name.trim().length).toBeGreaterThan(0);
        expect(item.category.trim().length).toBeGreaterThan(0);
        expect(item.name).not.toMatch(LONE_SURROGATE_PATTERN);
        expect(itemIds.has(item.id)).toBe(false);
        expect(itemNames.has(item.name)).toBe(false);
        itemIds.add(item.id);
        itemNames.add(item.name);
      }

      if (catalog.maps) {
        const mapIds = new Set<string>();
        const mapNames = new Set<string>();
        for (const map of catalog.maps) {
          expect(map.id.trim().length).toBeGreaterThan(0);
          expect(map.name.trim().length).toBeGreaterThan(0);
          expect(mapIds.has(map.id)).toBe(false);
          expect(mapNames.has(map.name)).toBe(false);
          mapIds.add(map.id);
          mapNames.add(map.name);
        }
      }
    }
  });
});

describe('gameDataEngine filter, pagination, and randomization', () => {
  it('filters characters and items with Vietnamese accent-insensitive search and roles/categories', () => {
    const lienQuan = getGameCatalog('lien-quan');
    expect(getCharacterRoles(lienQuan.characters)).toEqual([
      'Đấu sĩ',
      'Pháp sư',
      'Xạ thủ',
      'Sát thủ',
      'Trợ thủ',
      'Đỡ đòn',
    ]);
    expect(getItemCategories(lienQuan.items)).toEqual([
      'Công vật lý',
      'Công phép',
      'Phòng thủ',
      'Giày',
      'Đi rừng',
      'Phụ trợ',
    ]);

    const trieuVan = filterCharacters(lienQuan.characters, {
      query: 'trieu van',
    });
    expect(trieuVan.map((c) => c.name)).toEqual(['Triệu Vân']);

    // Secondary role match (Gildur is Pháp sư kiêm Đỡ đòn / Trợ thủ)
    const tanks = filterCharacters(lienQuan.characters, { role: 'Đỡ đòn' });
    expect(tanks.some((c) => c.name === 'Gildur')).toBe(true);

    const chuy = filterItems(lienQuan.items, { query: 'chuy bang suong' });
    expect(chuy.map((i) => i.name)).toEqual(['Chùy Băng Sương']);

    const cs2 = getGameCatalog('cs2');
    const ctItems = filterItems(cs2.items, { side: 'CT' });
    expect(ctItems.some((i) => i.name === 'M4A1-S')).toBe(true);
    expect(ctItems.some((i) => i.name === 'AK-47')).toBe(false);
  });

  it('filters maps by name, pool, and note with accent- and case-insensitive matching', () => {
    expect(filterMaps(CS2_MAPS)).toHaveLength(12);
    expect(filterMaps(CS2_MAPS, '   ')).toHaveLength(12);
    expect(filterMaps(CS2_MAPS, 'MIRAGE').map((m) => m.name)).toEqual([
      'Mirage',
    ]);
    expect(filterMaps(CS2_MAPS, 'active duty')).toHaveLength(7);
    expect(filterMaps(CS2_MAPS, 'HOSTAGE').map((m) => m.name)).toEqual([
      'Office',
      'Italy',
    ]);

    const viMaps: readonly GameMap[] = [
      {
        id: 'vi-1',
        name: 'Bản đồ Chính thức',
        pool: 'Active Duty',
        note: 'Đấu giải',
      },
      {
        id: 'vi-2',
        name: 'Bản đồ Dự bị',
        pool: 'Reserve',
        note: 'Giải trí',
      },
    ];
    expect(filterMaps(viMaps, 'du bi').map((m) => m.id)).toEqual(['vi-2']);
    expect(filterMaps(viMaps, 'chinh thuc').map((m) => m.id)).toEqual([
      'vi-1',
    ]);
    expect(filterMaps(viMaps, 'CHINH THUC').map((m) => m.id)).toEqual([
      'vi-1',
    ]);
    expect(filterMaps(viMaps, 'dau giai').map((m) => m.id)).toEqual(['vi-1']);
  });

  it('paginates lists cleanly and clamps out-of-range page numbers', () => {
    const lmht = getGameCatalog('lmht');
    const page1 = paginateItems(lmht.characters, 1, 24);
    expect(page1.page).toBe(1);
    expect(page1.totalItems).toBe(173);
    expect(page1.totalPages).toBe(8);
    expect(page1.items).toHaveLength(24);

    const clampedHigh = paginateItems(lmht.characters, 999, 24);
    expect(clampedHigh.page).toBe(8);
    expect(clampedHigh.items).toHaveLength(173 - 7 * 24);

    const clampedLow = paginateItems(lmht.characters, -3, 24);
    expect(clampedLow.page).toBe(1);

    const empty = paginateItems([], 3, 24);
    expect(empty).toEqual({
      items: [],
      page: 1,
      pageSize: 24,
      totalItems: 0,
      totalPages: 1,
    });
  });

  it('randomizeGamePick produces deterministic results with RandomOptions and handles small filtered pools', () => {
    const valorant = getGameCatalog('valorant');
    const fixedNow = () => '2026-11-26T11:00:00.000Z';

    // Sniper category only has 3 items; requesting 6 returns all 3 uniquely without crashing
    const smallPool = randomizeGamePick({
      catalog: valorant,
      mode: 'items',
      categoryFilter: 'Sniper',
      itemCount: 6,
      now: fixedNow,
      randomOptions: { randomInt: () => 0 },
    });

    expect(smallPool.ok).toBe(true);
    if (smallPool.ok) {
      expect(smallPool.data.character).toBeNull();
      expect(smallPool.data.items).toHaveLength(3);
      expect(new Set(smallPool.data.items.map((i) => i.id)).size).toBe(3);
      expect(parseRoomLastGameRandom(smallPool.data)).toEqual({
        status: 'ok',
        data: smallPool.data,
      });
    }

    // Character-only mode
    const charOnly = randomizeGamePick({
      catalog: valorant,
      mode: 'character',
      roleFilter: 'Duelist',
      now: fixedNow,
      randomOptions: { randomInt: () => 0 },
    });
    expect(charOnly.ok).toBe(true);
    if (charOnly.ok) {
      expect(charOnly.data.character?.role).toBe('Duelist');
      expect(charOnly.data.items).toEqual([]);
    }

    // Empty filter returns ok: false with clear Vietnamese message
    const noMatch = randomizeGamePick({
      catalog: valorant,
      mode: 'both',
      searchQuery: 'khong-ton-tai-xyz',
      now: fixedNow,
    });
    expect(noMatch.ok).toBe(false);
  });

  it('randomizeGamePick picks side-compatible CS2 gear and optional map, and works with real crypto', () => {
    const cs2 = getGameCatalog('cs2');
    const pickedCs2 = randomizeGamePick({
      catalog: cs2,
      mode: 'both',
      includeMap: true,
      now: () => '2026-11-26T12:00:00.000Z',
    });

    expect(pickedCs2.ok).toBe(true);
    if (pickedCs2.ok) {
      expect(pickedCs2.data.character).not.toBeNull();
      expect(pickedCs2.data.items.length).toBe(getDefaultRandomItemCount('cs2'));
      expect(pickedCs2.data.mapName).toBeTruthy();
      const charSide = pickedCs2.data.character?.side;
      for (const item of pickedCs2.data.items) {
        if (charSide && item.side) {
          expect(item.side === 'CT/T' || item.side === charSide).toBe(true);
        }
      }
    }

    // Real crypto across MOBA catalogs
    for (const gameId of ['lien-quan', 'lmht', 'valorant'] as const) {
      const catalog = getGameCatalog(gameId);
      const result = randomizeGamePick({ catalog, mode: 'both' });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.character).not.toBeNull();
        expect(result.data.items).toHaveLength(
          getDefaultRandomItemCount(gameId),
        );
        expect(result.data.mapName).toBeNull();
      }
    }
  });
});
