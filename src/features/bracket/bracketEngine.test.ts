import { describe, expect, it } from 'vitest';
import type { OnlineUser } from '../room/types.ts';
import type { ParsedTeamsStateResult } from '../teams/types.ts';
import {
  clearMatchWinner,
  generateKnockoutBracket,
  generateSeedOrder,
  nextPowerOfTwo,
  setMatchWinner,
  toOnlineBracketParticipants,
  toTeamBracketParticipants,
  toggleMatchWinner,
} from './bracketEngine.ts';
import {
  BRACKET_LABEL_MAX_LENGTH,
  MAX_BRACKET_PARTICIPANTS,
  parseBracketState,
} from './schemas.ts';
import type { BracketParticipant, BracketState } from './types.ts';

function makeParticipants(count: number): BracketParticipant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    label: `Người chơi ${idx + 1}`,
  }));
}

function makeFixedNow(iso = '2026-11-26T10:00:00.000Z'): () => string {
  return () => iso;
}

function makeIdentityRandomInt(): (max: number) => number {
  // For Fisher-Yates from i = n - 1 down to 1, returning i leaves order unchanged.
  return (max) => max - 1;
}

describe('bracketEngine — seeding and bye balance invariants', () => {
  it('computes nextPowerOfTwo and standard tournament seed order', () => {
    expect(nextPowerOfTwo(2)).toBe(2);
    expect(nextPowerOfTwo(3)).toBe(4);
    expect(nextPowerOfTwo(5)).toBe(8);
    expect(nextPowerOfTwo(9)).toBe(16);
    expect(nextPowerOfTwo(17)).toBe(32);
    expect(nextPowerOfTwo(33)).toBe(64);

    expect(generateSeedOrder(2)).toEqual([1, 2]);
    expect(generateSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(generateSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(generateSeedOrder(16)).toEqual([
      1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11,
    ]);
  });

  it('maintains zero bye-vs-bye and <= 1 half/quarter bye imbalance exhaustively for N = 2..32', () => {
    for (let n = 2; n <= 32; n += 1) {
      const participants = makeParticipants(n);
      const result = generateKnockoutBracket({
        mode: 'online',
        participants,
        randomInt: makeIdentityRandomInt(),
        now: makeFixedNow(),
      });

      expect(result.ok).toBe(true);
      if (!result.ok) {
        continue;
      }

      const bracket = result.data;
      const expectedSize = nextPowerOfTwo(n);
      const expectedByes = expectedSize - n;

      expect(bracket.bracketSize).toBe(expectedSize);
      expect(bracket.participantCount).toBe(n);
      expect(bracket.byeCount).toBe(expectedByes);
      expect(bracket.rounds).toHaveLength(Math.log2(expectedSize));

      const round0 = bracket.rounds[0];
      expect(round0).toBeDefined();
      if (!round0) {
        continue;
      }

      // Zero bye-vs-bye matches and consistent bye winner advancement
      let byeCount = 0;
      const seenIds = new Set<string>();

      for (const match of round0.matches) {
        expect(
          match.participantA === null && match.participantB === null,
        ).toBe(false);

        if (match.isBye) {
          byeCount += 1;
          expect(match.participantA).not.toBeNull();
          expect(match.participantB).toBeNull();
          expect(match.winnerId).toBe(match.participantA?.id);
        } else {
          expect(match.participantA).not.toBeNull();
          expect(match.participantB).not.toBeNull();
          expect(match.winnerId).toBeNull();
        }

        if (match.participantA) {
          seenIds.add(match.participantA.id);
        }
        if (match.participantB) {
          seenIds.add(match.participantB.id);
        }
      }

      expect(byeCount).toBe(expectedByes);
      expect(seenIds.size).toBe(n);

      // Halves bye balance <= 1 (when at least 2 matches in Round 1)
      if (round0.matches.length >= 2) {
        const half = round0.matches.length / 2;
        const topByes = round0.matches
          .slice(0, half)
          .filter((m) => m.isBye).length;
        const bottomByes = round0.matches
          .slice(half)
          .filter((m) => m.isBye).length;
        expect(Math.abs(topByes - bottomByes)).toBeLessThanOrEqual(1);
      }

      // Quarters bye balance <= 1 (when at least 4 matches in Round 1)
      if (round0.matches.length >= 4) {
        const quarter = round0.matches.length / 4;
        const quarterByes = [0, 1, 2, 3].map(
          (q) =>
            round0.matches
              .slice(q * quarter, (q + 1) * quarter)
              .filter((m) => m.isBye).length,
        );
        const minQuarter = Math.min(...quarterByes);
        const maxQuarter = Math.max(...quarterByes);
        expect(maxQuarter - minQuarter).toBeLessThanOrEqual(1);
      }

      expect(parseBracketState(bracket).status).toBe('ok');
    }
  });

  it('maintains bye and participant invariants across repeated real crypto runs', () => {
    const oddAndPowerBoundarySizes = [5, 6, 7, 9, 13, 17];
    for (const n of oddAndPowerBoundarySizes) {
      const participants = makeParticipants(n);
      for (let run = 0; run < 20; run += 1) {
        const result = generateKnockoutBracket({
          mode: 'online',
          participants,
          now: makeFixedNow(),
        });
        expect(result.ok).toBe(true);
        if (!result.ok) {
          continue;
        }
        const round0 = result.data.rounds[0];
        expect(round0?.matches.filter((m) => m.isBye)).toHaveLength(
          result.data.byeCount,
        );
        expect(
          round0?.matches.some(
            (m) => m.participantA === null && m.participantB === null,
          ),
        ).toBe(false);
        expect(parseBracketState(result.data).status).toBe('ok');
      }
    }
  });

  it('auto-advances Round 1 byes into Round 2 slots cleanly', () => {
    // N = 3 (bracketSize = 4, 1 bye)
    const r3 = generateKnockoutBracket({
      mode: 'teams',
      participants: makeParticipants(3),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow(),
    });
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      const round2 = r3.data.rounds[1];
      expect(round2?.matches).toHaveLength(1);
      expect(round2?.matches[0]?.participantA).not.toBeNull();
      expect(round2?.matches[0]?.participantB).toBeNull();
      expect(round2?.matches[0]?.winnerId).toBeNull();
    }

    // N = 5 (bracketSize = 8, 3 byes -> one Round 2 match immediately playable, one half-filled)
    const r5 = generateKnockoutBracket({
      mode: 'online',
      participants: makeParticipants(5),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow(),
    });
    expect(r5.ok).toBe(true);
    if (r5.ok) {
      const r2Matches = r5.data.rounds[1]?.matches ?? [];
      expect(r2Matches).toHaveLength(2);
      expect(r2Matches[0]?.participantA).not.toBeNull();
      expect(r2Matches[0]?.participantB).toBeNull();
      expect(r2Matches[0]?.winnerId).toBeNull();

      expect(r2Matches[1]?.participantA).not.toBeNull();
      expect(r2Matches[1]?.participantB).not.toBeNull();
      expect(r2Matches[1]?.winnerId).toBeNull();
    }

    // Powers of 2 (4, 8, 16) have 0 byes and all Round 2 slots null
    for (const n of [4, 8, 16]) {
      const res = generateKnockoutBracket({
        mode: 'online',
        participants: makeParticipants(n),
        randomInt: makeIdentityRandomInt(),
        now: makeFixedNow(),
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.byeCount).toBe(0);
        for (const m of res.data.rounds[1]?.matches ?? []) {
          expect(m.participantA).toBeNull();
          expect(m.participantB).toBeNull();
          expect(m.winnerId).toBeNull();
        }
      }
    }
  });

  it('produces reproducible brackets with deterministic randomInt, varies with real crypto, and never mutates input', () => {
    const input = makeParticipants(8);
    const snapshot = input.map((item) => ({ ...item }));

    const deterministic = generateKnockoutBracket({
      mode: 'online',
      participants: input,
      randomInt: () => 0,
      now: makeFixedNow(),
    });
    const deterministicRepeat = generateKnockoutBracket({
      mode: 'online',
      participants: input,
      randomInt: () => 0,
      now: makeFixedNow(),
    });

    expect(input).toEqual(snapshot);
    expect(deterministic).toEqual(deterministicRepeat);

    const seenFirstSlotIds = new Set<string>();
    for (let i = 0; i < 15; i += 1) {
      const res = generateKnockoutBracket({
        mode: 'online',
        participants: input,
        now: makeFixedNow(),
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        const firstId = res.data.rounds[0]?.matches[0]?.participantA?.id;
        if (firstId) {
          seenFirstSlotIds.add(firstId);
        }
      }
    }
    expect(seenFirstSlotIds.size).toBeGreaterThan(1);
  });

  it('assigns standard Vietnamese round names', () => {
    const namesFor = (n: number): string[] => {
      const res = generateKnockoutBracket({
        mode: 'online',
        participants: makeParticipants(n),
        randomInt: makeIdentityRandomInt(),
        now: makeFixedNow(),
      });
      expect(res.ok).toBe(true);
      return res.ok ? res.data.rounds.map((r) => r.name) : [];
    };

    expect(namesFor(2)).toEqual(['Chung kết']);
    expect(namesFor(3)).toEqual(['Bán kết', 'Chung kết']);
    expect(namesFor(4)).toEqual(['Bán kết', 'Chung kết']);
    expect(namesFor(6)).toEqual(['Tứ kết', 'Bán kết', 'Chung kết']);
    expect(namesFor(8)).toEqual(['Tứ kết', 'Bán kết', 'Chung kết']);
    expect(namesFor(12)).toEqual(['Vòng 1', 'Tứ kết', 'Bán kết', 'Chung kết']);
  });
});

describe('bracketEngine — winner progression & downstream recalculation', () => {
  function makeDeterministic8Bracket(): BracketState {
    const res = generateKnockoutBracket({
      mode: 'teams',
      participants: makeParticipants(8),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow('2026-11-26T10:00:00.000Z'),
    });
    if (!res.ok) {
      throw new Error(res.message);
    }
    return res.data;
  }

  function advance(
    state: BracketState,
    matchId: string,
    winnerId: string,
    time = '2026-11-26T10:01:00.000Z',
  ): BracketState {
    const res = setMatchWinner(state, matchId, winnerId, { now: () => time });
    if (!res.ok) {
      throw new Error(res.message);
    }
    return res.data;
  }

  it('handles N=2 champion emergence and toggle clear', () => {
    const gen = generateKnockoutBracket({
      mode: 'online',
      participants: makeParticipants(2),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow('2026-11-26T10:00:00.000Z'),
    });
    expect(gen.ok).toBe(true);
    if (!gen.ok) {
      return;
    }

    const match = gen.data.rounds[0]?.matches[0];
    expect(match?.participantA).not.toBeNull();
    if (!match?.participantA) {
      return;
    }

    const picked = toggleMatchWinner(
      gen.data,
      match.id,
      match.participantA.id,
      { now: makeFixedNow('2026-11-26T10:05:00.000Z') },
    );
    expect(picked.ok).toBe(true);
    if (!picked.ok) {
      return;
    }
    expect(picked.data.champion?.id).toBe(match.participantA.id);
    expect(picked.data.createdAt).toBe('2026-11-26T10:00:00.000Z');
    expect(picked.data.updatedAt).toBe('2026-11-26T10:05:00.000Z');

    const cleared = toggleMatchWinner(
      picked.data,
      match.id,
      match.participantA.id,
      { now: makeFixedNow('2026-11-26T10:06:00.000Z') },
    );
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) {
      return;
    }
    expect(cleared.data.champion).toBeNull();
    expect(cleared.data.rounds[0]?.matches[0]?.winnerId).toBeNull();
  });

  it('cascades clearing when old R1 winner won R2 and Final, while preserving sibling branch', () => {
    let state = makeDeterministic8Bracket();
    const r1m1 = state.rounds[0]!.matches[0]!;
    const r1m2 = state.rounds[0]!.matches[1]!;
    const r1m3 = state.rounds[0]!.matches[2]!;
    const r1m4 = state.rounds[0]!.matches[3]!;

    const aId = r1m1.participantA!.id;
    const bId = r1m1.participantB!.id;
    const cId = r1m2.participantA!.id;
    const siblingR2Winner = r1m3.participantA!.id;
    const siblingR1M4Winner = r1m4.participantB!.id;

    // Complete entire bracket: aId wins R1-M1 -> wins R2-M1 -> wins Final
    state = advance(state, 'r1-m1', aId);
    state = advance(state, 'r1-m2', cId);
    state = advance(state, 'r1-m3', siblingR2Winner);
    state = advance(state, 'r1-m4', siblingR1M4Winner);
    state = advance(state, 'r2-m1', aId);
    state = advance(state, 'r2-m2', siblingR2Winner);
    state = advance(state, 'r3-m1', aId);

    expect(state.champion?.id).toBe(aId);

    // Change R1-M1 winner from aId to bId
    const changed = setMatchWinner(state, 'r1-m1', bId, {
      now: makeFixedNow('2026-11-26T10:10:00.000Z'),
    });
    expect(changed.ok).toBe(true);
    if (!changed.ok) {
      return;
    }

    const next = changed.data;
    expect(next.rounds[0]?.matches[0]?.winnerId).toBe(bId);
    expect(next.rounds[1]?.matches[0]?.participantA?.id).toBe(bId);
    expect(next.rounds[1]?.matches[0]?.participantB?.id).toBe(cId);
    expect(next.rounds[1]?.matches[0]?.winnerId).toBeNull();
    expect(next.rounds[2]?.matches[0]?.participantA).toBeNull();
    expect(next.rounds[2]?.matches[0]?.winnerId).toBeNull();
    expect(next.champion).toBeNull();

    // Sibling branch must be completely untouched
    expect(next.rounds[0]?.matches[2]?.winnerId).toBe(siblingR2Winner);
    expect(next.rounds[0]?.matches[3]?.winnerId).toBe(siblingR1M4Winner);
    expect(next.rounds[1]?.matches[1]?.winnerId).toBe(siblingR2Winner);
    expect(next.rounds[2]?.matches[0]?.participantB?.id).toBe(siblingR2Winner);
    expect(parseBracketState(next).status).toBe('ok');
  });

  it('cascades clearing even when old R1 winner LOST in R2 to opponent C', () => {
    let state = makeDeterministic8Bracket();
    const r1m1 = state.rounds[0]!.matches[0]!;
    const r1m2 = state.rounds[0]!.matches[1]!;
    const r1m3 = state.rounds[0]!.matches[2]!;
    const r1m4 = state.rounds[0]!.matches[3]!;

    const aId = r1m1.participantA!.id;
    const bId = r1m1.participantB!.id;
    const cId = r1m2.participantA!.id;
    const siblingWinner = r1m3.participantA!.id;

    state = advance(state, 'r1-m1', aId);
    state = advance(state, 'r1-m2', cId);
    state = advance(state, 'r1-m3', siblingWinner);
    state = advance(state, 'r1-m4', r1m4.participantA!.id);
    // In R2-M1, opponent C beats A, and C wins the Final!
    state = advance(state, 'r2-m1', cId);
    state = advance(state, 'r2-m2', siblingWinner);
    state = advance(state, 'r3-m1', cId);
    expect(state.champion?.id).toBe(cId);

    // Now host corrects R1-M1 from A to B: C never played B, so R2-M1 and Final MUST clear
    const changed = setMatchWinner(state, 'r1-m1', bId, {
      now: makeFixedNow('2026-11-26T10:15:00.000Z'),
    });
    expect(changed.ok).toBe(true);
    if (!changed.ok) {
      return;
    }

    const next = changed.data;
    expect(next.rounds[1]?.matches[0]?.participantA?.id).toBe(bId);
    expect(next.rounds[1]?.matches[0]?.participantB?.id).toBe(cId);
    expect(next.rounds[1]?.matches[0]?.winnerId).toBeNull();
    expect(next.rounds[2]?.matches[0]?.participantA).toBeNull();
    expect(next.rounds[2]?.matches[0]?.participantB?.id).toBe(siblingWinner);
    expect(next.rounds[2]?.matches[0]?.winnerId).toBeNull();
    expect(next.champion).toBeNull();
    expect(parseBracketState(next).status).toBe('ok');
  });

  it('recalculates N=6 bracket with R1 byes without corrupting bye matches', () => {
    const gen = generateKnockoutBracket({
      mode: 'online',
      participants: makeParticipants(6),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow(),
    });
    expect(gen.ok).toBe(true);
    if (!gen.ok) {
      return;
    }

    let state = gen.data;
    // With N=6, B=8, seedOrder=[1,8,4,5,2,7,3,6]:
    // R1-M1 (1,BYE), R1-M2 (4,5), R1-M3 (2,BYE), R1-M4 (3,6)
    const r1m2 = state.rounds[0]!.matches[1]!;
    const r1m4 = state.rounds[0]!.matches[3]!;
    state = advance(state, 'r1-m2', r1m2.participantA!.id);
    state = advance(state, 'r1-m4', r1m4.participantA!.id);
    state = advance(state, 'r2-m1', state.rounds[1]!.matches[0]!.participantA!.id);

    // Now change R1-M2 winner -> clears R2-M1 while leaving R1-M1 bye & R2-M2 intact
    const updated = setMatchWinner(state, 'r1-m2', r1m2.participantB!.id);
    expect(updated.ok).toBe(true);
    if (!updated.ok) {
      return;
    }
    expect(updated.data.rounds[0]?.matches[0]?.isBye).toBe(true);
    expect(updated.data.rounds[0]?.matches[0]?.winnerId).toBe(
      state.rounds[0]!.matches[0]!.participantA!.id,
    );
    expect(updated.data.rounds[1]?.matches[0]?.winnerId).toBeNull();
    expect(updated.data.rounds[1]?.matches[1]?.participantB?.id).toBe(
      r1m4.participantA!.id,
    );
    expect(parseBracketState(updated.data).status).toBe('ok');
  });

  it('supports clearMatchWinner on R2 and idempotent setMatchWinner', () => {
    let state = makeDeterministic8Bracket();
    state = advance(state, 'r1-m1', state.rounds[0]!.matches[0]!.participantA!.id);
    state = advance(state, 'r1-m2', state.rounds[0]!.matches[1]!.participantA!.id);
    state = advance(state, 'r1-m3', state.rounds[0]!.matches[2]!.participantA!.id);
    state = advance(state, 'r1-m4', state.rounds[0]!.matches[3]!.participantA!.id);

    const r2Winner = state.rounds[1]!.matches[0]!.participantA!.id;
    state = advance(state, 'r2-m1', r2Winner);
    state = advance(state, 'r2-m2', state.rounds[1]!.matches[1]!.participantA!.id);
    state = advance(state, 'r3-m1', r2Winner);
    expect(state.champion?.id).toBe(r2Winner);

    // Idempotent setMatchWinner returns identical state reference
    const idempotent = setMatchWinner(state, 'r3-m1', r2Winner);
    expect(idempotent.ok).toBe(true);
    if (idempotent.ok) {
      expect(idempotent.data).toBe(state);
    }

    const clearedR2 = clearMatchWinner(state, 'r2-m1');
    expect(clearedR2.ok).toBe(true);
    if (clearedR2.ok) {
      expect(clearedR2.data.rounds[1]?.matches[0]?.participantA).not.toBeNull();
      expect(clearedR2.data.rounds[1]?.matches[0]?.participantB).not.toBeNull();
      expect(clearedR2.data.rounds[1]?.matches[0]?.winnerId).toBeNull();
      expect(clearedR2.data.rounds[2]?.matches[0]?.participantA).toBeNull();
      expect(clearedR2.data.champion).toBeNull();
    }
  });

  it('rejects invalid winner mutations cleanly', () => {
    const gen = generateKnockoutBracket({
      mode: 'online',
      participants: makeParticipants(3),
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow(),
    });
    expect(gen.ok).toBe(true);
    if (!gen.ok) {
      return;
    }

    const state = gen.data;
    const byeMatch = state.rounds[0]!.matches[0]!;
    expect(byeMatch.isBye).toBe(true);

    expect(
      setMatchWinner(state, byeMatch.id, byeMatch.participantA!.id).ok,
    ).toBe(false);
    expect(clearMatchWinner(state, byeMatch.id).ok).toBe(false);
    expect(
      toggleMatchWinner(state, byeMatch.id, byeMatch.participantA!.id).ok,
    ).toBe(false);

    // Pending match (R2-M1 has participantB = null)
    const pendingMatch = state.rounds[1]!.matches[0]!;
    expect(
      setMatchWinner(state, pendingMatch.id, byeMatch.participantA!.id).ok,
    ).toBe(false);

    // Unknown matchId and unknown winnerId
    expect(setMatchWinner(state, 'unknown-match', 'p-1').ok).toBe(false);
    expect(setMatchWinner(state, 'r1-m2', 'nonexistent-player').ok).toBe(false);
  });
});

describe('bracketEngine — sanitization, bounds, and source adapters', () => {
  it('sanitizes lone surrogates, control chars, truncates to 60 code points, and deduplicates by ID only', () => {
    const longEmojiLabel = '🔥'.repeat(70);
    const participants: BracketParticipant[] = [
      { id: 'u1', label: '  Minh\uD83D\u0000  ' },
      { id: 'u1', label: 'Minh trùng ID' },
      { id: 'u2', label: 'Cùng tên' },
      { id: 'u3', label: 'Cùng tên' },
      { id: 'u4', label: longEmojiLabel },
      { id: 'u5', label: '\uD83D\u0007   ' }, // empty after sanitization -> dropped
    ];

    const res = generateKnockoutBracket({
      mode: 'online',
      participants,
      randomInt: makeIdentityRandomInt(),
      now: makeFixedNow(),
    });

    expect(res.ok).toBe(true);
    if (!res.ok) {
      return;
    }

    expect(res.data.participantCount).toBe(4);
    const flatLabels = res.data.rounds[0]!.matches.flatMap((m) =>
      [m.participantA?.label, m.participantB?.label].filter(
        (v): v is string => v !== undefined,
      ),
    );

    expect(flatLabels).toContain('Minh');
    expect(flatLabels.filter((l) => l === 'Cùng tên')).toHaveLength(2);
    expect(flatLabels).toContain('🔥'.repeat(BRACKET_LABEL_MAX_LENGTH));
    expect(parseBracketState(res.data).status).toBe('ok');
  });

  it('rejects < 2 or > 64 valid participants', () => {
    expect(
      generateKnockoutBracket({
        mode: 'online',
        participants: makeParticipants(1),
      }).ok,
    ).toBe(false);

    expect(
      generateKnockoutBracket({
        mode: 'online',
        participants: makeParticipants(MAX_BRACKET_PARTICIPANTS + 1),
      }).ok,
    ).toBe(false);
  });

  it('converts teams state and online users into BracketParticipant arrays', () => {
    const parsedTeams: ParsedTeamsStateResult = {
      status: 'ok',
      data: {
        version: 1,
        teamCount: 2,
        createdAt: '2026-11-26T09:00:00.000Z',
        teams: [
          {
            id: 'team-1',
            name: 'Team 1 🔥\uD83D',
            members: [{ userId: 'u1', nickname: 'An' }],
          },
          {
            id: 'team-2',
            name: 'Team 2',
            members: [{ userId: 'u2', nickname: 'Bình' }],
          },
        ],
      },
    };
    expect(toTeamBracketParticipants(parsedTeams)).toEqual([
      { id: 'team-1', label: 'Team 1 🔥' },
      { id: 'team-2', label: 'Team 2' },
    ]);
    expect(
      toTeamBracketParticipants({ status: 'empty', data: null }),
    ).toEqual([]);

    const users: OnlineUser[] = [
      {
        userId: 'u1',
        nickname: 'An',
        joinedAt: '2026-11-26T09:00:00.000Z',
        isHost: true,
        isSelf: true,
      },
      {
        userId: 'u1',
        nickname: 'An duplicate',
        joinedAt: '2026-11-26T09:01:00.000Z',
        isHost: true,
        isSelf: true,
      },
      {
        userId: 'u2',
        nickname: 'An',
        joinedAt: '2026-11-26T09:02:00.000Z',
        isHost: false,
        isSelf: false,
      },
    ];
    expect(toOnlineBracketParticipants(users)).toEqual([
      { id: 'u1', label: 'An' },
      { id: 'u2', label: 'An' },
    ]);
  });
});
