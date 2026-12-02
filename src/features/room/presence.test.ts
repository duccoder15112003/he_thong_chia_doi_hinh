import { describe, expect, it } from 'vitest';
import { mapPresenceStateToUsers } from './presence.ts';

describe('mapPresenceStateToUsers', () => {
  it('deduplicates multi-tab entries per userId and preserves earliest joinedAt', () => {
    const users = mapPresenceStateToUsers(
      {
        'user-b': [
          { nickname: 'Bình', joinedAt: '2026-11-26T10:05:00.000Z' },
          { nickname: 'Bình (Tab 2)', joinedAt: '2026-11-26T10:01:00.000Z' },
        ],
      },
      'host-1',
      'user-b',
    );

    expect(users).toEqual([
      {
        userId: 'user-b',
        nickname: 'Bình (Tab 2)',
        joinedAt: '2026-11-26T10:01:00.000Z',
        isHost: false,
        isSelf: true,
      },
    ]);
  });

  it('drops empty arrays and malformed entries without a valid nickname', () => {
    const users = mapPresenceStateToUsers(
      {
        'empty-user': [],
        'bad-shape': [null, 42, { nickname: '   ' }, { joinedAt: '2026-11-26T10:00:00Z' }],
        'valid-user': [{ nickname: '  An  ', joinedAt: '2026-11-26T10:02:00Z' }],
      },
      'host-1',
      'valid-user',
    );

    expect(users).toEqual([
      {
        userId: 'valid-user',
        nickname: 'An',
        joinedAt: '2026-11-26T10:02:00Z',
        isHost: false,
        isSelf: true,
      },
    ]);
  });

  it('marks isHost & isSelf and sorts host first then Vietnamese locale alphabetical', () => {
    const users = mapPresenceStateToUsers(
      {
        'u-3': [{ nickname: 'Đức', joinedAt: '2026-11-26T10:02:00Z' }],
        'u-1': [{ nickname: 'Dũng', joinedAt: '2026-11-26T10:03:00Z' }],
        'u-host': [{ nickname: 'Trưởng Phòng', joinedAt: '2026-11-26T10:00:00Z' }],
        'u-2': [{ nickname: 'An', joinedAt: '2026-11-26T10:01:00Z' }],
      },
      'u-host',
      'u-1',
    );

    expect(users.map((u) => [u.userId, u.nickname, u.isHost, u.isSelf])).toEqual([
      ['u-host', 'Trưởng Phòng', true, false],
      ['u-2', 'An', false, false],
      ['u-1', 'Dũng', false, true],
      ['u-3', 'Đức', false, false],
    ]);
  });

  it('preserves valid astral emojis and strips lone surrogates in presence entries', () => {
    const exactEmoji = `${'a'.repeat(29)}😀`;
    const users = mapPresenceStateToUsers(
      {
        'u-emoji': [{ nickname: exactEmoji, joinedAt: '2026-11-26T10:01:00Z' }],
        'u-lone-only': [{ nickname: '\uD83D', joinedAt: '2026-11-26T10:02:00Z' }],
        'u-mixed': [{ nickname: 'An\uD83D', joinedAt: '2026-11-26T10:03:00Z\uDC00' }],
      },
      'u-host',
      'u-emoji',
    );

    expect(users).toEqual([
      {
        userId: 'u-emoji',
        nickname: exactEmoji,
        joinedAt: '2026-11-26T10:01:00Z',
        isHost: false,
        isSelf: true,
      },
      {
        userId: 'u-mixed',
        nickname: 'An',
        joinedAt: '2026-11-26T10:03:00Z',
        isHost: false,
        isSelf: false,
      },
    ]);
  });
});
