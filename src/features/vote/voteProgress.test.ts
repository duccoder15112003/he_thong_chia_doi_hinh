import { describe, expect, it } from 'vitest';
import { MAX_SLOTS_PER_ROOM } from './schemas.ts';
import type { VoteSlot } from './types.ts';
import { computeSlotPercentage, summarizeSlots } from './voteProgress.ts';

function makeSlot(id: string, n: number): VoteSlot {
  return {
    id,
    room: 'GAME24',
    label: `Khung giờ ${id}`,
    n,
    createdAt: '2026-11-26T08:00:00.000Z',
    votedByMe: false,
  };
}

describe('computeSlotPercentage', () => {
  it('returns 0 when slotVotes is 0, negative, or non-finite', () => {
    expect(computeSlotPercentage(0, 5, 10)).toBe(0);
    expect(computeSlotPercentage(-3, 5, 10)).toBe(0);
    expect(computeSlotPercentage(Number.NaN, 5, 10)).toBe(0);
    expect(computeSlotPercentage(Number.POSITIVE_INFINITY, 5, 10)).toBe(0);
  });

  it('uses maxVotes as denominator when onlineCount is 0', () => {
    expect(computeSlotPercentage(3, 6, 0)).toBe(50);
    expect(computeSlotPercentage(6, 6, 0)).toBe(100);
  });

  it('uses onlineCount when onlineCount exceeds maxVotes and caps at 100 when maxVotes exceeds onlineCount', () => {
    expect(computeSlotPercentage(2, 4, 8)).toBe(25);
    expect(computeSlotPercentage(5, 5, 3)).toBe(100);
    expect(computeSlotPercentage(3, 5, 3)).toBe(60);
  });

  it('guards against negative or NaN maxVotes/onlineCount', () => {
    expect(computeSlotPercentage(2, Number.NaN, -5)).toBe(100);
  });
});

describe('summarizeSlots', () => {
  it('handles empty slot list', () => {
    expect(summarizeSlots([])).toEqual({
      maxVotes: 0,
      totalVotes: 0,
      slotCount: 0,
      maxSlots: MAX_SLOTS_PER_ROOM,
      remainingSlots: MAX_SLOTS_PER_ROOM,
      leadingSlotIds: [],
    });
  });

  it('returns empty leadingSlotIds when all slots have 0 votes', () => {
    const summary = summarizeSlots([makeSlot('s1', 0), makeSlot('s2', 0)]);
    expect(summary.maxVotes).toBe(0);
    expect(summary.totalVotes).toBe(0);
    expect(summary.leadingSlotIds).toEqual([]);
    expect(summary.remainingSlots).toBe(18);
  });

  it('collects all tied leading slot IDs and clamps remainingSlots at 0', () => {
    const slots = Array.from({ length: 22 }, (_, index) =>
      makeSlot(`s${index}`, index === 1 || index === 4 ? 5 : 2),
    );
    const summary = summarizeSlots(slots);

    expect(summary.maxVotes).toBe(5);
    expect(summary.totalVotes).toBe(2 * 20 + 5 * 2);
    expect(summary.slotCount).toBe(22);
    expect(summary.remainingSlots).toBe(0);
    expect(summary.leadingSlotIds).toEqual(['s1', 's4']);
  });
});
