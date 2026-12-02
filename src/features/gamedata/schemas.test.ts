import { describe, expect, it } from 'vitest';
import {
  GAME_RANDOM_MAX_ITEMS,
  parseRoomLastGameRandom,
  sanitizeGameDataText,
  toGameRandomJson,
} from './schemas.ts';
import type { GameRandomResult } from './types.ts';

describe('gamedata schemas', () => {
  it('sanitizeGameDataText strips lone surrogates and ASCII control characters', () => {
    expect(
      sanitizeGameDataText('  \u0000Ahri\uD83D 🔥\uDC00\t\u001F\u007F  '),
    ).toBe('Ahri 🔥');
  });

  it('parseRoomLastGameRandom handles empty, other_feature (draw), ok, and malformed payloads', () => {
    expect(parseRoomLastGameRandom(null)).toEqual({
      status: 'empty',
      data: null,
    });
    expect(parseRoomLastGameRandom(undefined)).toEqual({
      status: 'empty',
      data: null,
    });

    // Option A sharing: Draw payloads in rooms.last must be treated as other_feature
    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'draw_one',
        source: 'room',
        winner: { id: 'u1', label: 'Minh' },
        candidateCount: 3,
        createdAt: '2026-11-26T08:00:00.000Z',
      }),
    ).toEqual({ status: 'other_feature', data: null });

    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'draw_order',
        source: 'custom',
        items: [
          { id: 'c1', label: 'A' },
          { id: 'c2', label: 'B' },
        ],
        createdAt: '2026-11-26T08:00:00.000Z',
      }),
    ).toEqual({ status: 'other_feature', data: null });

    const validBoth: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'cs2',
      mode: 'both',
      character: {
        id: 'cs2-sas',
        name: 'SAS',
        role: 'CT',
        side: 'CT',
      },
      items: [
        {
          id: 'cs2-item-m4a1-s',
          name: 'M4A1-S',
          category: 'Rifle',
          side: 'CT',
        },
      ],
      mapName: 'Mirage',
      createdAt: '2026-11-26T10:00:00.000Z',
    };

    expect(parseRoomLastGameRandom(validBoth)).toEqual({
      status: 'ok',
      data: validBoth,
    });

    // Malformed payloads
    expect(parseRoomLastGameRandom(42)).toEqual({
      status: 'malformed',
      data: null,
    });
    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'game_random',
        gameId: 'unknown-game',
        mode: 'character',
        character: { id: '1', name: 'Test', role: 'Role' },
        items: [],
        mapName: null,
        createdAt: '2026-11-26T10:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });

    // Mode invariant violations
    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'game_random',
        gameId: 'lmht',
        mode: 'character',
        character: null,
        items: [],
        mapName: null,
        createdAt: '2026-11-26T10:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });

    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'game_random',
        gameId: 'lmht',
        mode: 'items',
        character: null,
        items: [],
        mapName: null,
        createdAt: '2026-11-26T10:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });

    // Lone-surrogate-only name becomes empty after sanitization -> malformed
    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'game_random',
        gameId: 'lmht',
        mode: 'character',
        character: { id: 'c1', name: '\uD83D', role: 'Pháp sư' },
        items: [],
        mapName: null,
        createdAt: '2026-11-26T10:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });

    // Too many items
    expect(
      parseRoomLastGameRandom({
        version: 1,
        kind: 'game_random',
        gameId: 'lmht',
        mode: 'items',
        character: null,
        items: Array.from({ length: GAME_RANDOM_MAX_ITEMS + 1 }, (_, i) => ({
          id: `i-${i}`,
          name: `Item ${i}`,
          category: 'Cat',
        })),
        mapName: null,
        createdAt: '2026-11-26T10:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });
  });

  it('toGameRandomJson outputs explicit null (never undefined) and round-trips cleanly', () => {
    const itemsOnly: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'valorant',
      mode: 'items',
      character: null,
      items: [{ id: 'val-item-vandal', name: 'Vandal', category: 'Rifle' }],
      mapName: null,
      createdAt: '2026-11-26T10:15:00.000Z',
    };

    const json = toGameRandomJson(itemsOnly);
    expect(json).toEqual({
      version: 1,
      kind: 'game_random',
      gameId: 'valorant',
      mode: 'items',
      character: null,
      items: [{ id: 'val-item-vandal', name: 'Vandal', category: 'Rifle' }],
      mapName: null,
      createdAt: '2026-11-26T10:15:00.000Z',
    });

    const roundTripped: unknown = JSON.parse(JSON.stringify(json));
    expect(parseRoomLastGameRandom(roundTripped)).toEqual({
      status: 'ok',
      data: itemsOnly,
    });
  });
});
