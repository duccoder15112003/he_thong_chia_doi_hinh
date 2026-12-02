import { z } from 'zod';
import type { Json } from '../../lib/database.types.ts';
import {
  countCodePoints,
  sliceCodePoints,
  stripLoneSurrogates,
} from '../../lib/text.ts';
import type {
  CustomListParseResult,
  DrawEntry,
  DrawResult,
  ParsedDrawLastResult,
} from './types.ts';

export const DRAW_MIN_ITEMS_ONE = 1;
export const DRAW_MIN_ITEMS_ORDER = 2;
export const DRAW_MAX_ITEMS = 100;
export const DRAW_ITEM_MAX_LENGTH = 80;
export const DRAW_RAW_TEXT_MAX_LENGTH = 20_000;

export const drawModeSchema = z.enum(['draw_one', 'shuffle_order']);
export const drawSourceSchema = z.enum(['room', 'custom']);

export const drawEntrySchema = z.object({
  id: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(128)),
  label: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(DRAW_ITEM_MAX_LENGTH)),
});

export const drawOneResultSchema = z.object({
  version: z.literal(1).default(1),
  kind: z.literal('draw_one'),
  source: drawSourceSchema,
  winner: drawEntrySchema,
  candidateCount: z.number().int().min(DRAW_MIN_ITEMS_ONE).max(DRAW_MAX_ITEMS),
  createdAt: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1)),
});

export const drawOrderResultSchema = z.object({
  version: z.literal(1).default(1),
  kind: z.literal('draw_order'),
  source: drawSourceSchema,
  items: z
    .array(drawEntrySchema)
    .min(DRAW_MIN_ITEMS_ORDER)
    .max(DRAW_MAX_ITEMS),
  createdAt: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1)),
});

export const drawResultSchema = z.discriminatedUnion('kind', [
  drawOneResultSchema,
  drawOrderResultSchema,
]);

/**
 * Strips unpaired UTF-16 surrogates and ASCII control characters (0x00..0x1F, 0x7F),
 * then trims outer whitespace. Plain text characters like `<`, `>`, `&` are preserved
 * because React JSX escapes text nodes.
 */
export function sanitizeDrawText(raw: string): string {
  let cleaned = '';
  for (const ch of stripLoneSurrogates(raw)) {
    const code = ch.codePointAt(0);
    if (code !== undefined && code >= 0x20 && code !== 0x7f) {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}

export function parseCustomDrawList(
  rawText: string,
  options?: { readonly deduplicate?: boolean },
): CustomListParseResult {
  if (countCodePoints(rawText) > DRAW_RAW_TEXT_MAX_LENGTH) {
    return {
      ok: false,
      message: `Danh sách tự nhập quá dài (tối đa ${DRAW_RAW_TEXT_MAX_LENGTH} ký tự).`,
    };
  }

  const lines = rawText.split(/\r?\n/);
  const cleanedLabels: string[] = [];

  for (const line of lines) {
    const label = sanitizeDrawText(line);
    if (!label) {
      continue;
    }
    const labelLength = countCodePoints(label);
    if (labelLength > DRAW_ITEM_MAX_LENGTH) {
      return {
        ok: false,
        message: `Mỗi mục tối đa ${DRAW_ITEM_MAX_LENGTH} ký tự (mục "${sliceCodePoints(label, 20)}..." đang có ${labelLength} ký tự).`,
      };
    }
    cleanedLabels.push(label);
  }

  if (cleanedLabels.length === 0) {
    return {
      ok: false,
      message: 'Vui lòng nhập ít nhất 1 mục (mỗi dòng 1 mục).',
    };
  }

  const seen = new Set<string>();
  const deduplicatedLabels: string[] = [];
  let duplicateCount = 0;

  for (const label of cleanedLabels) {
    if (seen.has(label)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(label);
    deduplicatedLabels.push(label);
  }

  const finalLabels =
    options?.deduplicate === true ? deduplicatedLabels : cleanedLabels;

  if (finalLabels.length > DRAW_MAX_ITEMS) {
    return {
      ok: false,
      message: `Chỉ hỗ trợ tối đa ${DRAW_MAX_ITEMS} mục cho mỗi lần bốc thăm (hiện có ${finalLabels.length} mục).`,
    };
  }

  const items: DrawEntry[] = finalLabels.map((label, index) => ({
    id: `custom-${index + 1}`,
    label,
  }));

  return {
    ok: true,
    items,
    duplicateCount,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseRoomLastDraw(raw: unknown): ParsedDrawLastResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', data: null };
  }

  // Share rooms.last cleanly with Milestone 6 (e.g., kind: 'game_random').
  if (isPlainObject(raw)) {
    const kind = raw['kind'];
    if (
      typeof kind === 'string' &&
      kind !== 'draw_one' &&
      kind !== 'draw_order'
    ) {
      return { status: 'other_feature', data: null };
    }
  }

  const parsed = drawResultSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 'malformed', data: null };
  }

  return { status: 'ok', data: parsed.data };
}

export function toDrawResultJson(result: DrawResult): Json {
  if (result.kind === 'draw_one') {
    return {
      version: result.version,
      kind: result.kind,
      source: result.source,
      winner: {
        id: result.winner.id,
        label: result.winner.label,
      },
      candidateCount: result.candidateCount,
      createdAt: result.createdAt,
    };
  }

  return {
    version: result.version,
    kind: result.kind,
    source: result.source,
    items: result.items.map((item) => ({
      id: item.id,
      label: item.label,
    })),
    createdAt: result.createdAt,
  };
}
