import { describe, expect, it } from 'vitest';
import {
  MAX_TEAM_COUNT,
  MIN_TEAM_COUNT,
  TEAM_MEMBER_NICKNAME_MAX,
} from './schemas.ts';
import { normalizeTeamParticipants, splitUsersIntoTeams } from './splitTeams.ts';

function makeUsers(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    userId: `user-${index + 1}`,
    nickname: `Player ${index + 1}`,
  }));
}

describe('splitTeams', () => {
  it('splits evenly and with at-most-1 size difference across 2..8 teams', () => {
    for (let teamCount = MIN_TEAM_COUNT; teamCount <= MAX_TEAM_COUNT; teamCount += 1) {
      const users = makeUsers(teamCount);
      const result = splitUsersIntoTeams(users, teamCount, {
        now: () => '2026-11-26T08:00:00.000Z',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) {
        continue;
      }

      expect(result.data.teamCount).toBe(teamCount);
      expect(result.data.teams).toHaveLength(teamCount);
      expect(result.data.teams.map((t) => t.id)).toEqual(
        Array.from({ length: teamCount }, (_, idx) => `team-${idx + 1}`),
      );
      expect(result.data.teams.map((t) => t.name)).toEqual(
        Array.from({ length: teamCount }, (_, idx) => `Team ${idx + 1}`),
      );
      expect(result.data.teams.every((t) => t.members.length === 1)).toBe(true);
    }

    // 10 users into 3 teams -> sizes 4, 3, 3
    const split10of3 = splitUsersIntoTeams(makeUsers(10), 3);
    expect(split10of3.ok).toBe(true);
    if (split10of3.ok) {
      expect(split10of3.data.teams.map((t) => t.members.length)).toEqual([4, 3, 3]);
    }

    // 11 users into 4 teams -> sizes 3, 3, 3, 2
    const split11of4 = splitUsersIntoTeams(makeUsers(11), 4);
    expect(split11of4.ok).toBe(true);
    if (split11of4.ok) {
      expect(split11of4.data.teams.map((t) => t.members.length)).toEqual([
        3, 3, 3, 2,
      ]);
      const allIds = split11of4.data.teams.flatMap((t) =>
        t.members.map((m) => m.userId),
      );
      expect(new Set(allIds).size).toBe(11);
    }
  });

  it('deduplicates by userId while preserving distinct userIds with identical nicknames', () => {
    const participants = normalizeTeamParticipants([
      { userId: 'u1', nickname: '  Minh  ' },
      { userId: 'u1', nickname: 'Minh duplicate session' },
      { userId: 'u2', nickname: 'Minh' },
      { userId: '  ', nickname: 'Empty user' },
      { userId: 'u3', nickname: '   ' },
    ]);

    expect(participants).toEqual([
      { userId: 'u1', nickname: 'Minh' },
      { userId: 'u2', nickname: 'Minh' },
    ]);

    // u1 duplicated twice + u2 => only 2 unique users, so splitting into 3 fails
    const insufficient = splitUsersIntoTeams(
      [
        { userId: 'u1', nickname: 'Minh' },
        { userId: 'u1', nickname: 'Minh' },
        { userId: 'u2', nickname: 'Minh' },
      ],
      3,
    );
    expect(insufficient.ok).toBe(false);
    if (!insufficient.ok) {
      expect(insufficient.message).toContain('Cần ít nhất 3 người đang online');
    }
  });

  it('returns clear Vietnamese errors for empty list, insufficient users, and invalid teamCount', () => {
    const empty = splitUsersIntoTeams([], 2);
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.message).toContain('Chưa có người chơi nào đang online');
    }

    const oneUser = splitUsersIntoTeams(makeUsers(1), 2);
    expect(oneUser.ok).toBe(false);
    if (!oneUser.ok) {
      expect(oneUser.message).toContain('Cần ít nhất 2 người đang online');
    }

    const invalidCount = splitUsersIntoTeams(makeUsers(5), 9);
    expect(invalidCount.ok).toBe(false);
    if (!invalidCount.ok) {
      expect(invalidCount.message).toContain('tối đa 8');
    }
  });

  it('produces reproducible team assignments when deterministic randomInt is injected', () => {
    // randomInt: () => 0 reverses/rotates deterministically:
    // ['u1','u2','u3','u4'] with j=0 at i=3,2,1 -> ['u2','u3','u4','u1']
    const result = splitUsersIntoTeams(makeUsers(4), 2, {
      randomInt: () => 0,
      now: () => '2026-11-26T09:00:00.000Z',
    });

    expect(result).toEqual({
      ok: true,
      data: {
        version: 1,
        teamCount: 2,
        createdAt: '2026-11-26T09:00:00.000Z',
        teams: [
          {
            id: 'team-1',
            name: 'Team 1',
            members: [
              { userId: 'user-2', nickname: 'Player 2' },
              { userId: 'user-4', nickname: 'Player 4' },
            ],
          },
          {
            id: 'team-2',
            name: 'Team 2',
            members: [
              { userId: 'user-3', nickname: 'Player 3' },
              { userId: 'user-1', nickname: 'Player 1' },
            ],
          },
        ],
      },
    });
  });

  it('truncates member nicknames by code points and strips lone surrogates safely', () => {
    const exact60 = `${'a'.repeat(TEAM_MEMBER_NICKNAME_MAX - 1)}😀`;
    const over60 = `${'a'.repeat(TEAM_MEMBER_NICKNAME_MAX)}😀`;

    const participants = normalizeTeamParticipants([
      { userId: 'u1', nickname: exact60 },
      { userId: 'u2', nickname: over60 },
      { userId: 'u3', nickname: '\uD83D' },
      { userId: '\uDC00', nickname: 'Ignored' },
    ]);

    expect(participants).toEqual([
      { userId: 'u1', nickname: exact60 },
      { userId: 'u2', nickname: 'a'.repeat(TEAM_MEMBER_NICKNAME_MAX) },
    ]);

    const split = splitUsersIntoTeams(
      [
        { userId: 'u1', nickname: exact60 },
        { userId: 'u2', nickname: 'B' },
      ],
      2,
    );
    expect(split.ok).toBe(true);
    if (split.ok) {
      const serialized = JSON.stringify(split.data);
      expect(serialized).not.toMatch(
        /(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/,
      );
      const members = split.data.teams.flatMap((t) => t.members);
      expect(members.find((m) => m.userId === 'u1')?.nickname).toBe(exact60);
    }
  });
});
