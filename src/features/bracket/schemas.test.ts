import { describe, expect, it } from 'vitest';
import { generateKnockoutBracket, setMatchWinner } from './bracketEngine.ts';
import { parseBracketState, toBracketJson } from './schemas.ts';
import type { BracketParticipant } from './types.ts';

function makeBracket(count: number) {
  const participants: BracketParticipant[] = Array.from(
    { length: count },
    (_, i) => ({
      id: `p-${i + 1}`,
      label: `Đội ${i + 1}`,
    }),
  );
  const res = generateKnockoutBracket({
    mode: 'teams',
    participants,
    randomInt: (max) => max - 1,
    now: () => '2026-11-26T10:00:00.000Z',
  });
  if (!res.ok) {
    throw new Error(res.message);
  }
  return res.data;
}

describe('bracket schemas', () => {
  it('returns empty for null and undefined', () => {
    expect(parseBracketState(null)).toEqual({ status: 'empty', data: null });
    expect(parseBracketState(undefined)).toEqual({
      status: 'empty',
      data: null,
    });
  });

  it('round-trips valid brackets (N=2, N=5 with byes, completed with champion) through JSON', () => {
    const b2 = makeBracket(2);
    const b2Won = setMatchWinner(
      b2,
      'r1-m1',
      b2.rounds[0]!.matches[0]!.participantA!.id,
      { now: () => '2026-11-26T10:05:00.000Z' },
    );
    expect(b2Won.ok).toBe(true);
    if (b2Won.ok) {
      const roundTripped = JSON.parse(
        JSON.stringify(toBracketJson(b2Won.data)),
      ) as unknown;
      const parsed = parseBracketState(roundTripped);
      expect(parsed).toEqual({ status: 'ok', data: b2Won.data });
    }

    const b5 = makeBracket(5);
    const roundTripped5 = JSON.parse(
      JSON.stringify(toBracketJson(b5)),
    ) as unknown;
    expect(parseBracketState(roundTripped5)).toEqual({
      status: 'ok',
      data: b5,
    });
  });

  it('rejects structural and semantic invariant violations as malformed', () => {
    // 1. Non-power-of-2 bracketSize
    const nonPow2 = { ...makeBracket(4), bracketSize: 6 };
    expect(parseBracketState(nonPow2).status).toBe('malformed');

    // 2. Mismatched byeCount
    const badByeCount = { ...makeBracket(5), byeCount: 1 };
    expect(parseBracketState(badByeCount).status).toBe('malformed');

    // 3. Bye-vs-bye match in Round 0
    const b4 = makeBracket(4);
    const byeVsBye = {
      ...b4,
      rounds: [
        {
          ...b4.rounds[0]!,
          matches: [
            {
              ...b4.rounds[0]!.matches[0]!,
              participantA: null,
              participantB: null,
              isBye: true,
              winnerId: null,
            },
            b4.rounds[0]!.matches[1]!,
          ],
        },
        b4.rounds[1]!,
      ],
    };
    expect(parseBracketState(byeVsBye).status).toBe('malformed');

    // 4. Bye match with null/wrong winnerId
    const b3 = makeBracket(3);
    const badByeWinner = {
      ...b3,
      rounds: [
        {
          ...b3.rounds[0]!,
          matches: [
            {
              ...b3.rounds[0]!.matches[0]!,
              winnerId: null,
            },
            b3.rounds[0]!.matches[1]!,
          ],
        },
        {
          ...b3.rounds[1]!,
          matches: [
            {
              ...b3.rounds[1]!.matches[0]!,
              participantA: null,
            },
          ],
        },
      ],
    };
    expect(parseBracketState(badByeWinner).status).toBe('malformed');

    // 5. isBye: true in Round > 0
    const byeInR2 = {
      ...b4,
      rounds: [
        b4.rounds[0]!,
        {
          ...b4.rounds[1]!,
          matches: [
            {
              ...b4.rounds[1]!.matches[0]!,
              isBye: true,
            },
          ],
        },
      ],
    };
    expect(parseBracketState(byeInR2).status).toBe('malformed');

    // 6. Stale Round 2 participant not matching Round 1 winner
    const staleR2 = {
      ...b4,
      rounds: [
        b4.rounds[0]!,
        {
          ...b4.rounds[1]!,
          matches: [
            {
              ...b4.rounds[1]!.matches[0]!,
              participantA: { id: 'p-1', label: 'Đội 1' },
            },
          ],
        },
      ],
    };
    expect(parseBracketState(staleR2).status).toBe('malformed');

    // 7. Duplicate participant IDs in Round 0
    const dupParticipant = {
      ...b2Base(),
      rounds: [
        {
          roundIndex: 0,
          name: 'Chung kết',
          matches: [
            {
              id: 'r1-m1',
              roundIndex: 0,
              matchIndex: 0,
              participantA: { id: 'p-1', label: 'A' },
              participantB: { id: 'p-1', label: 'B' },
              isBye: false,
              winnerId: null,
            },
          ],
        },
      ],
    };
    expect(parseBracketState(dupParticipant).status).toBe('malformed');

    // 8. Champion present when Final winnerId is null
    const badChampion = {
      ...b4,
      champion: { id: 'p-1', label: 'Đội 1' },
    };
    expect(parseBracketState(badChampion).status).toBe('malformed');
  });

  it('strips trailing lone surrogates cleanly and rejects lone-surrogate-only strings', () => {
    const b2 = makeBracket(2);
    const withTrailingSurrogate = {
      ...b2,
      rounds: [
        {
          ...b2.rounds[0]!,
          matches: [
            {
              ...b2.rounds[0]!.matches[0]!,
              participantA: { id: 'p-1', label: 'Team 🔥\uD83D' },
            },
          ],
        },
      ],
    };
    const parsed = parseBracketState(withTrailingSurrogate);
    expect(parsed.status).toBe('ok');
    if (parsed.status === 'ok') {
      expect(parsed.data.rounds[0]?.matches[0]?.participantA?.label).toBe(
        'Team 🔥',
      );
    }

    const surrogateOnly = {
      ...b2,
      rounds: [
        {
          ...b2.rounds[0]!,
          matches: [
            {
              ...b2.rounds[0]!.matches[0]!,
              participantA: { id: 'p-1', label: '\uD83D' },
            },
          ],
        },
      ],
    };
    expect(parseBracketState(surrogateOnly).status).toBe('malformed');
  });
});

function b2Base() {
  return makeBracket(2);
}
