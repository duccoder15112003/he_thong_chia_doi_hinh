import { describe, expect, it } from 'vitest';
import {
  DRAW_ITEM_MAX_LENGTH,
  DRAW_MAX_ITEMS,
  DRAW_RAW_TEXT_MAX_LENGTH,
  parseCustomDrawList,
  parseRoomLastDraw,
  sanitizeDrawText,
  toDrawResultJson,
} from './schemas.ts';
import type { DrawOneResult, DrawOrderResult } from './types.ts';

describe('draw schemas', () => {
  it('sanitizeDrawText removes ASCII control characters while preserving plain text', () => {
    expect(sanitizeDrawText('  \u0000Hello\u0007\t <script>&,\u001F\u007F  ')).toBe(
      'Hello <script>&,',
    );
  });

  it('parseCustomDrawList parses LF/CRLF lines, drops blanks, and preserves plain text', () => {
    const xssPayload = '<img src=x onerror=alert(1)>';
    const raw = `  Minh  \r\n\r\n  ${xssPayload}  \n   \nHuy & Lan\n`;

    const result = parseCustomDrawList(raw);
    expect(result).toEqual({
      ok: true,
      duplicateCount: 0,
      items: [
        { id: 'custom-1', label: 'Minh' },
        { id: 'custom-2', label: xssPayload },
        { id: 'custom-3', label: 'Huy & Lan' },
      ],
    });
  });

  it('parseCustomDrawList counts duplicates and deduplicates only when requested', () => {
    const raw = 'An\nBình\nAn\nCường\nBình';

    const keepDuplicates = parseCustomDrawList(raw, { deduplicate: false });
    expect(keepDuplicates).toEqual({
      ok: true,
      duplicateCount: 2,
      items: [
        { id: 'custom-1', label: 'An' },
        { id: 'custom-2', label: 'Bình' },
        { id: 'custom-3', label: 'An' },
        { id: 'custom-4', label: 'Cường' },
        { id: 'custom-5', label: 'Bình' },
      ],
    });

    const uniqueOnly = parseCustomDrawList(raw, { deduplicate: true });
    expect(uniqueOnly).toEqual({
      ok: true,
      duplicateCount: 2,
      items: [
        { id: 'custom-1', label: 'An' },
        { id: 'custom-2', label: 'Bình' },
        { id: 'custom-3', label: 'Cường' },
      ],
    });
  });

  it('parseCustomDrawList rejects empty input, oversized items, >100 items, and >20k chars', () => {
    const empty = parseCustomDrawList('   \n\r\n  \u0000 ');
    expect(empty.ok).toBe(false);

    const tooLongItem = parseCustomDrawList('a'.repeat(DRAW_ITEM_MAX_LENGTH + 1));
    expect(tooLongItem.ok).toBe(false);
    if (!tooLongItem.ok) {
      expect(tooLongItem.message).toContain(`tối đa ${DRAW_ITEM_MAX_LENGTH}`);
    }

    const tooManyItems = parseCustomDrawList(
      Array.from({ length: DRAW_MAX_ITEMS + 1 }, (_, i) => `Item ${i + 1}`).join(
        '\n',
      ),
    );
    expect(tooManyItems.ok).toBe(false);
    if (!tooManyItems.ok) {
      expect(tooManyItems.message).toContain(`tối đa ${DRAW_MAX_ITEMS}`);
    }

    const oversizedRaw = parseCustomDrawList(
      'x'.repeat(DRAW_RAW_TEXT_MAX_LENGTH + 1),
    );
    expect(oversizedRaw.ok).toBe(false);
  });

  it('parseRoomLastDraw distinguishes empty, ok, other_feature (M6), and malformed payloads', () => {
    expect(parseRoomLastDraw(null)).toEqual({ status: 'empty', data: null });
    expect(parseRoomLastDraw(undefined)).toEqual({
      status: 'empty',
      data: null,
    });

    const drawOne: DrawOneResult = {
      version: 1,
      kind: 'draw_one',
      source: 'room',
      winner: { id: 'u1', label: 'An' },
      candidateCount: 3,
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    expect(parseRoomLastDraw(drawOne)).toEqual({ status: 'ok', data: drawOne });

    const drawOrder: DrawOrderResult = {
      version: 1,
      kind: 'draw_order',
      source: 'custom',
      items: [
        { id: 'custom-1', label: 'Map A' },
        { id: 'custom-2', label: 'Map B' },
      ],
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    expect(parseRoomLastDraw(drawOrder)).toEqual({
      status: 'ok',
      data: drawOrder,
    });

    // M6 gamedata payload sharing rooms.last must be treated as other_feature, not malformed
    expect(
      parseRoomLastDraw({
        version: 1,
        kind: 'game_random',
        game: 'lmht',
        champion: 'Ahri',
      }),
    ).toEqual({ status: 'other_feature', data: null });

    expect(parseRoomLastDraw({ kind: 'draw_one' })).toEqual({
      status: 'malformed',
      data: null,
    });
    expect(parseRoomLastDraw(123)).toEqual({
      status: 'malformed',
      data: null,
    });
  });

  it('toDrawResultJson round-trips both draw_one and draw_order cleanly', () => {
    const drawOne: DrawOneResult = {
      version: 1,
      kind: 'draw_one',
      source: 'room',
      winner: { id: 'u1', label: 'An' },
      candidateCount: 2,
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    const parsedOne: unknown = JSON.parse(
      JSON.stringify(toDrawResultJson(drawOne)),
    );
    expect(parseRoomLastDraw(parsedOne)).toEqual({ status: 'ok', data: drawOne });

    const drawOrder: DrawOrderResult = {
      version: 1,
      kind: 'draw_order',
      source: 'custom',
      items: [
        { id: 'custom-1', label: 'One' },
        { id: 'custom-2', label: 'Two' },
      ],
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    const parsedOrder: unknown = JSON.parse(
      JSON.stringify(toDrawResultJson(drawOrder)),
    );
    expect(parseRoomLastDraw(parsedOrder)).toEqual({
      status: 'ok',
      data: drawOrder,
    });
  });

  it('handles astral emojis by code points and strips lone surrogates in draw schemas', () => {
    expect(sanitizeDrawText('An\uD83D 😀🎉🇻🇳 \uDC00')).toBe('An 😀🎉🇻🇳');

    const exact80Emojis = '😀'.repeat(DRAW_ITEM_MAX_LENGTH);
    const parsedExact = parseCustomDrawList(exact80Emojis);
    expect(parsedExact.ok).toBe(true);
    if (parsedExact.ok) {
      expect(parsedExact.items[0]?.label).toBe(exact80Emojis);
    }

    const over80Emojis = '😀'.repeat(DRAW_ITEM_MAX_LENGTH + 1);
    const parsedOver = parseCustomDrawList(over80Emojis);
    expect(parsedOver.ok).toBe(false);
    if (!parsedOver.ok) {
      expect(parsedOver.message).toContain(
        `đang có ${DRAW_ITEM_MAX_LENGTH + 1} ký tự`,
      );
    }

    const previewBoundary = `${'a'.repeat(19)}😀${'b'.repeat(70)}`;
    const parsedBoundary = parseCustomDrawList(previewBoundary);
    expect(parsedBoundary.ok).toBe(false);
    if (!parsedBoundary.ok) {
      expect(parsedBoundary.message).toContain(`${'a'.repeat(19)}😀...`);
      expect(parsedBoundary.message).not.toMatch(
        /(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/,
      );
    }

    expect(
      parseRoomLastDraw({
        version: 1,
        kind: 'draw_one',
        source: 'custom',
        winner: { id: 'c1', label: '\uD83D' },
        candidateCount: 1,
        createdAt: '2026-11-26T08:00:00.000Z',
      }),
    ).toEqual({ status: 'malformed', data: null });
  });
});
