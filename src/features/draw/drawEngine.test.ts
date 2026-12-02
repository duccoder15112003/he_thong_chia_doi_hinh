import { describe, expect, it } from 'vitest';
import { runDraw, toRoomDrawEntries } from './drawEngine.ts';
import { DRAW_ITEM_MAX_LENGTH, DRAW_MAX_ITEMS } from './schemas.ts';

describe('drawEngine', () => {
  it('toRoomDrawEntries deduplicates by userId while keeping duplicate nicknames', () => {
    const entries = toRoomDrawEntries([
      { userId: 'u1', nickname: '  Minh  ' },
      { userId: 'u1', nickname: 'Minh dup' },
      { userId: 'u2', nickname: 'Minh' },
      { userId: '  ', nickname: 'Ignored' },
      { userId: 'u3', nickname: '   ' },
    ]);

    expect(entries).toEqual([
      { id: 'u1', label: 'Minh' },
      { id: 'u2', label: 'Minh' },
    ]);
  });

  it('runDraw mode draw_one supports >= 1 entry and uses deterministic randomInt', () => {
    const singleResult = runDraw({
      mode: 'draw_one',
      source: 'room',
      entries: [{ id: 'u1', label: 'Solo' }],
      now: () => '2026-11-26T08:00:00.000Z',
    });

    expect(singleResult).toEqual({
      ok: true,
      data: {
        version: 1,
        kind: 'draw_one',
        source: 'room',
        winner: { id: 'u1', label: 'Solo' },
        candidateCount: 1,
        createdAt: '2026-11-26T08:00:00.000Z',
      },
    });

    const multiResult = runDraw({
      mode: 'draw_one',
      source: 'custom',
      entries: [
        { id: 'c1', label: 'First' },
        { id: 'c2', label: 'Second' },
        { id: 'c3', label: 'Third' },
      ],
      randomInt: () => 2,
      now: () => '2026-11-26T08:05:00.000Z',
    });

    expect(multiResult).toEqual({
      ok: true,
      data: {
        version: 1,
        kind: 'draw_one',
        source: 'custom',
        winner: { id: 'c3', label: 'Third' },
        candidateCount: 3,
        createdAt: '2026-11-26T08:05:00.000Z',
      },
    });
  });

  it('runDraw mode shuffle_order requires >= 2 entries and shuffles all items', () => {
    const tooFew = runDraw({
      mode: 'shuffle_order',
      source: 'room',
      entries: [{ id: 'u1', label: 'Only One' }],
    });
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) {
      expect(tooFew.message).toContain('Cần ít nhất 2');
    }

    const shuffled = runDraw({
      mode: 'shuffle_order',
      source: 'custom',
      entries: [
        { id: 'c1', label: 'A' },
        { id: 'c2', label: 'B' },
        { id: 'c3', label: 'C' },
      ],
      randomInt: () => 0,
      now: () => '2026-11-26T08:10:00.000Z',
    });

    expect(shuffled).toEqual({
      ok: true,
      data: {
        version: 1,
        kind: 'draw_order',
        source: 'custom',
        items: [
          { id: 'c2', label: 'B' },
          { id: 'c3', label: 'C' },
          { id: 'c1', label: 'A' },
        ],
        createdAt: '2026-11-26T08:10:00.000Z',
      },
    });
  });

  it('runDraw rejects empty entries and > DRAW_MAX_ITEMS entries', () => {
    expect(
      runDraw({
        mode: 'draw_one',
        source: 'room',
        entries: [],
      }).ok,
    ).toBe(false);

    const tooMany = Array.from({ length: DRAW_MAX_ITEMS + 1 }, (_, i) => ({
      id: `id-${i}`,
      label: `Entry ${i}`,
    }));
    const overflow = runDraw({
      mode: 'draw_one',
      source: 'custom',
      entries: tooMany,
    });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.message).toContain(`tối đa ${DRAW_MAX_ITEMS}`);
    }
  });

  it('toRoomDrawEntries and runDraw truncate by code points and strip lone surrogates', () => {
    const exact80 = `${'a'.repeat(DRAW_ITEM_MAX_LENGTH - 1)}😀`;
    const over80 = `${'a'.repeat(DRAW_ITEM_MAX_LENGTH)}😀`;

    const roomEntries = toRoomDrawEntries([
      { userId: 'u1', nickname: exact80 },
      { userId: 'u2', nickname: over80 },
      { userId: 'u3', nickname: '\uD83D' },
    ]);

    expect(roomEntries).toEqual([
      { id: 'u1', label: exact80 },
      { id: 'u2', label: 'a'.repeat(DRAW_ITEM_MAX_LENGTH) },
    ]);

    const result = runDraw({
      mode: 'draw_one',
      source: 'custom',
      entries: [{ id: 'c1', label: exact80 }],
    });
    expect(result.ok).toBe(true);
    if (result.ok && result.data.kind === 'draw_one') {
      expect(result.data.winner.label).toBe(exact80);
      expect(JSON.stringify(result.data)).not.toMatch(
        /(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/,
      );
    }
  });
});
