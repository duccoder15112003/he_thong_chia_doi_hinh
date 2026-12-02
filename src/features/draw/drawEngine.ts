import {
  pickRandomItem,
  type RandomOptions,
  shuffleArray,
} from '../../lib/random.ts';
import { sliceCodePoints } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import {
  DRAW_ITEM_MAX_LENGTH,
  DRAW_MAX_ITEMS,
  DRAW_MIN_ITEMS_ORDER,
  sanitizeDrawText,
} from './schemas.ts';
import type {
  DrawEntry,
  DrawMode,
  DrawSource,
  ExecuteDrawResult,
} from './types.ts';

export interface RunDrawParams extends RandomOptions {
  readonly mode: DrawMode;
  readonly source: DrawSource;
  readonly entries: readonly DrawEntry[];
  readonly now?: () => string;
}

export function toRoomDrawEntries(
  users: readonly Pick<OnlineUser, 'userId' | 'nickname'>[],
): DrawEntry[] {
  const seenUserIds = new Set<string>();
  const entries: DrawEntry[] = [];

  for (const user of users) {
    const id = sanitizeDrawText(user.userId);
    const rawLabel = sanitizeDrawText(user.nickname);
    if (!id || !rawLabel || seenUserIds.has(id)) {
      continue;
    }

    seenUserIds.add(id);
    entries.push({
      id,
      label: sliceCodePoints(rawLabel, DRAW_ITEM_MAX_LENGTH),
    });
  }

  return entries;
}

function normalizeEntries(entries: readonly DrawEntry[]): DrawEntry[] {
  const cleaned: DrawEntry[] = [];

  for (const entry of entries) {
    const id = sanitizeDrawText(entry.id);
    const rawLabel = sanitizeDrawText(entry.label);
    if (!id || !rawLabel) {
      continue;
    }
    cleaned.push({
      id,
      label: sliceCodePoints(rawLabel, DRAW_ITEM_MAX_LENGTH),
    });
  }

  return cleaned;
}

export function runDraw(params: RunDrawParams): ExecuteDrawResult {
  const cleaned = normalizeEntries(params.entries);

  if (cleaned.length === 0) {
    return {
      ok: false,
      message: 'Chưa có người chơi hoặc mục nào để bốc thăm.',
    };
  }

  if (cleaned.length > DRAW_MAX_ITEMS) {
    return {
      ok: false,
      message: `Chỉ hỗ trợ tối đa ${DRAW_MAX_ITEMS} mục cho mỗi lần bốc thăm (hiện có ${cleaned.length} mục).`,
    };
  }

  const createdAt = params.now ? params.now() : new Date().toISOString();

  if (params.mode === 'draw_one') {
    const winner = pickRandomItem(cleaned, params);
    return {
      ok: true,
      data: {
        version: 1,
        kind: 'draw_one',
        source: params.source,
        winner,
        candidateCount: cleaned.length,
        createdAt,
      },
    };
  }

  if (cleaned.length < DRAW_MIN_ITEMS_ORDER) {
    return {
      ok: false,
      message: 'Cần ít nhất 2 người hoặc mục để xáo thứ tự.',
    };
  }

  const items = shuffleArray(cleaned, params);
  return {
    ok: true,
    data: {
      version: 1,
      kind: 'draw_order',
      source: params.source,
      items,
      createdAt,
    },
  };
}
