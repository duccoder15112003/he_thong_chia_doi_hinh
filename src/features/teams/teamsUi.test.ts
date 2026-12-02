import { describe, expect, it } from 'vitest';
import { getTeamsAnnouncementText } from './teamsUi.ts';
import type { TeamsState } from './types.ts';

function makeTeamsState(createdAt: string): TeamsState {
  return {
    version: 1,
    teamCount: 2,
    createdAt,
    teams: [
      {
        id: 'team-1',
        name: 'Team 1',
        members: [
          { userId: 'u1', nickname: 'An' },
          { userId: 'u2', nickname: 'Bình' },
        ],
      },
      {
        id: 'team-2',
        name: 'Team 2',
        members: [{ userId: 'u3', nickname: 'Chi' }],
      },
    ],
  };
}

describe('getTeamsAnnouncementText', () => {
  it('returns empty string for non-ok states', () => {
    expect(getTeamsAnnouncementText({ status: 'empty', data: null })).toBe('');
    expect(getTeamsAnnouncementText({ status: 'malformed', data: null })).toBe(
      '',
    );
  });

  it('includes formatted HH:mm:ss timestamp so consecutive re-splits announce distinctly', () => {
    const first = getTeamsAnnouncementText(
      { status: 'ok', data: makeTeamsState('2026-11-26T08:00:01.000Z') },
      'UTC',
    );
    const second = getTeamsAnnouncementText(
      { status: 'ok', data: makeTeamsState('2026-11-26T08:00:05.000Z') },
      'UTC',
    );

    expect(first).toBe('Đã cập nhật kết quả chia 3 người vào 2 team lúc 08:00:01.');
    expect(second).toBe(
      'Đã cập nhật kết quả chia 3 người vào 2 team lúc 08:00:05.',
    );
    expect(first).not.toBe(second);
  });

  it('omits time suffix gracefully when createdAt is not a valid date', () => {
    expect(
      getTeamsAnnouncementText({
        status: 'ok',
        data: makeTeamsState('invalid-timestamp'),
      }),
    ).toBe('Đã cập nhật kết quả chia 3 người vào 2 team.');
  });
});
