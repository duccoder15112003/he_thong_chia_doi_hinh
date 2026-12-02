import { describe, expect, it } from 'vitest';
import {
  MAX_TEAM_COUNT,
  MIN_TEAM_COUNT,
  parseTeamsState,
  teamCountSchema,
  teamsStateSchema,
  toTeamsJson,
} from './schemas.ts';
import type { TeamsState } from './types.ts';

function makeValidTeamsState(): TeamsState {
  return {
    version: 1,
    teamCount: 2,
    createdAt: '2026-11-26T08:00:00.000Z',
    teams: [
      {
        id: 'team-1',
        name: 'Team 1',
        members: [{ userId: 'u1', nickname: 'An' }],
      },
      {
        id: 'team-2',
        name: 'Team 2',
        members: [{ userId: 'u2', nickname: 'Bình' }],
      },
    ],
  };
}

describe('teams schemas', () => {
  it('teamCountSchema accepts integers 2..8 and rejects out-of-range or non-integers', () => {
    for (let count = MIN_TEAM_COUNT; count <= MAX_TEAM_COUNT; count += 1) {
      expect(teamCountSchema.safeParse(count).success).toBe(true);
    }

    expect(teamCountSchema.safeParse(1).success).toBe(false);
    expect(teamCountSchema.safeParse(9).success).toBe(false);
    expect(teamCountSchema.safeParse(2.5).success).toBe(false);
    expect(teamCountSchema.safeParse(Number.NaN).success).toBe(false);
  });

  it('teamsStateSchema validates matching teamCount and non-empty team members', () => {
    const valid = makeValidTeamsState();
    expect(teamsStateSchema.safeParse(valid).success).toBe(true);

    // Defaults version to 1 when omitted
    const withoutVersion = {
      teamCount: valid.teamCount,
      createdAt: valid.createdAt,
      teams: valid.teams,
    };
    const parsedWithoutVersion = teamsStateSchema.safeParse(withoutVersion);
    expect(parsedWithoutVersion.success).toBe(true);
    if (parsedWithoutVersion.success) {
      expect(parsedWithoutVersion.data.version).toBe(1);
    }

    // Mismatched teamCount vs teams.length
    expect(
      teamsStateSchema.safeParse({
        ...valid,
        teamCount: 3,
      }).success,
    ).toBe(false);

    // Empty team members rejected
    expect(
      teamsStateSchema.safeParse({
        ...valid,
        teams: [
          valid.teams[0],
          { id: 'team-2', name: 'Team 2', members: [] },
        ],
      }).success,
    ).toBe(false);
  });

  it('parseTeamsState differentiates empty, ok, and malformed payloads safely', () => {
    expect(parseTeamsState(null)).toEqual({ status: 'empty', data: null });
    expect(parseTeamsState(undefined)).toEqual({ status: 'empty', data: null });

    const valid = makeValidTeamsState();
    expect(parseTeamsState(valid)).toEqual({ status: 'ok', data: valid });

    expect(parseTeamsState({ teams: 'bad' })).toEqual({
      status: 'malformed',
      data: null,
    });
    expect(parseTeamsState([])).toEqual({ status: 'malformed', data: null });
    expect(parseTeamsState(42)).toEqual({ status: 'malformed', data: null });
  });

  it('toTeamsJson produces plain JSON that round-trips cleanly', () => {
    const valid = makeValidTeamsState();
    const json = toTeamsJson(valid);
    const roundTripped: unknown = JSON.parse(JSON.stringify(json));
    expect(parseTeamsState(roundTripped)).toEqual({
      status: 'ok',
      data: valid,
    });
  });

  it('strips lone surrogates from team fields and rejects lone-surrogate-only strings', () => {
    const valid = makeValidTeamsState();
    const loneOnly = parseTeamsState({
      ...valid,
      teams: [
        {
          id: 'team-1',
          name: 'Team 1',
          members: [{ userId: 'u1', nickname: '\uD83D' }],
        },
        valid.teams[1],
      ],
    });
    expect(loneOnly.status).toBe('malformed');

    const withTrailingLone = parseTeamsState({
      ...valid,
      teams: [
        {
          id: 'team-1',
          name: 'Team 1 \uD83D',
          members: [{ userId: 'u1', nickname: 'An\uDC00' }],
        },
        valid.teams[1],
      ],
    });
    expect(withTrailingLone.status).toBe('ok');
    if (withTrailingLone.status === 'ok') {
      expect(withTrailingLone.data.teams[0]?.name).toBe('Team 1');
      expect(withTrailingLone.data.teams[0]?.members[0]?.nickname).toBe('An');
    }
  });
});
