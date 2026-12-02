import { z } from 'zod';
import type { Json } from '../../lib/database.types.ts';
import { stripLoneSurrogates } from '../../lib/text.ts';
import { supportedGameSchema } from '../room/games.ts';
import type {
  GameRandomPickedCharacter,
  GameRandomPickedItem,
  GameRandomResult,
  ParsedRoomGameRandomResult,
} from './types.ts';

export const GAME_RANDOM_MIN_ITEMS = 1;
export const GAME_RANDOM_MAX_ITEMS = 6;
export const GAME_DATA_LABEL_MAX_LENGTH = 120;

const cleanRequiredString = (maxLength: number) =>
  z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(maxLength));

export const gameRandomModeSchema = z.enum(['both', 'character', 'items']);
export const cs2SideSchema = z.enum(['CT', 'T']);
export const cs2ItemSideSchema = z.enum(['CT', 'T', 'CT/T']);

export const gameRandomPickedCharacterSchema = z.object({
  id: cleanRequiredString(128),
  name: cleanRequiredString(GAME_DATA_LABEL_MAX_LENGTH),
  role: cleanRequiredString(64),
  side: cs2SideSchema.optional(),
});

export const gameRandomPickedItemSchema = z.object({
  id: cleanRequiredString(128),
  name: cleanRequiredString(GAME_DATA_LABEL_MAX_LENGTH),
  category: cleanRequiredString(64),
  side: cs2ItemSideSchema.optional(),
});

export const gameRandomResultSchema = z
  .object({
    version: z.literal(1).default(1),
    kind: z.literal('game_random'),
    gameId: supportedGameSchema,
    mode: gameRandomModeSchema,
    character: gameRandomPickedCharacterSchema.nullable(),
    items: z.array(gameRandomPickedItemSchema).max(GAME_RANDOM_MAX_ITEMS),
    mapName: cleanRequiredString(GAME_DATA_LABEL_MAX_LENGTH).nullable(),
    createdAt: cleanRequiredString(64),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'character' && value.character === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'Kết quả random nhân vật/tướng không được để trống.',
        path: ['character'],
      });
    }
    if (value.mode === 'items' && value.items.length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Kết quả random trang bị/vũ khí cần ít nhất 1 mục.',
        path: ['items'],
      });
    }
    if (
      value.mode === 'both' &&
      value.character === null &&
      value.items.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Kết quả random cần có ít nhất nhân vật hoặc trang bị.',
        path: ['character'],
      });
    }
  });

/**
 * Strips unpaired UTF-16 surrogates and ASCII control characters (0x00..0x1F, 0x7F),
 * then trims outer whitespace.
 */
export function sanitizeGameDataText(raw: string): string {
  let cleaned = '';
  for (const ch of stripLoneSurrogates(raw)) {
    const code = ch.codePointAt(0);
    if (code !== undefined && code >= 0x20 && code !== 0x7f) {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseRoomLastGameRandom(
  raw: unknown,
): ParsedRoomGameRandomResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', data: null };
  }

  // Share rooms.last cleanly with features/draw (kind: 'draw_one' | 'draw_order').
  if (isPlainObject(raw)) {
    const kind = raw['kind'];
    if (typeof kind === 'string' && kind !== 'game_random') {
      return { status: 'other_feature', data: null };
    }
  }

  const parsed = gameRandomResultSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 'malformed', data: null };
  }

  return { status: 'ok', data: parsed.data };
}

function toPickedCharacterJson(
  character: GameRandomPickedCharacter | null,
): Json {
  if (character === null) {
    return null;
  }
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

function toPickedItemJson(item: GameRandomPickedItem): Json {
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

export function toGameRandomJson(result: GameRandomResult): Json {
  return {
    version: result.version,
    kind: result.kind,
    gameId: result.gameId,
    mode: result.mode,
    character: toPickedCharacterJson(result.character),
    items: result.items.map(toPickedItemJson),
    mapName: result.mapName ?? null,
    createdAt: result.createdAt,
  };
}
