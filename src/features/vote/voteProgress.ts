import { MAX_SLOTS_PER_ROOM } from './schemas.ts';
import type { VoteProgressSummary, VoteSlot } from './types.ts';

function toNonNegativeFinite(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function computeSlotPercentage(
  slotVotes: number,
  maxVotes: number,
  onlineCount = 0,
): number {
  const safeVotes = toNonNegativeFinite(slotVotes);
  if (safeVotes === 0) {
    return 0;
  }

  const safeMaxVotes = toNonNegativeFinite(maxVotes);
  const safeOnlineCount = toNonNegativeFinite(onlineCount);
  const denominator =
    safeOnlineCount > 0
      ? Math.max(safeOnlineCount, safeMaxVotes, safeVotes, 1)
      : Math.max(safeMaxVotes, safeVotes, 1);

  return Math.min(100, Math.round((safeVotes / denominator) * 100));
}

export function summarizeSlots(
  slots: readonly VoteSlot[],
): VoteProgressSummary {
  let maxVotes = 0;
  let totalVotes = 0;

  for (const slot of slots) {
    const votes = toNonNegativeFinite(slot.n);
    totalVotes += votes;
    if (votes > maxVotes) {
      maxVotes = votes;
    }
  }

  const leadingSlotIds =
    maxVotes > 0
      ? slots
          .filter((slot) => toNonNegativeFinite(slot.n) === maxVotes)
          .map((slot) => slot.id)
      : [];

  const slotCount = slots.length;
  return {
    maxVotes,
    totalVotes,
    slotCount,
    maxSlots: MAX_SLOTS_PER_ROOM,
    remainingSlots: Math.max(0, MAX_SLOTS_PER_ROOM - slotCount),
    leadingSlotIds,
  };
}
