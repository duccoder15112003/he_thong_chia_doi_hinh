import { describe, expect, it } from 'vitest';
import {
  getBracketAnnouncementText,
  getBracketMatchStatus,
  getBracketSlotLabel,
} from './bracketUi.ts';
import type { BracketMatch, BracketState } from './types.ts';

function makeBracketState(overrides?: Partial<BracketState>): BracketState {
  return {
    version: 1,
    mode: 'teams',
    bracketSize: 4,
    participantCount: 4,
    byeCount: 0,
    rounds: [
      {
        roundIndex: 0,
        name: 'Bán kết',
        matches: [
          {
            id: 'r1-m1',
            roundIndex: 0,
            matchIndex: 0,
            participantA: { id: 't1', label: 'Team 1' },
            participantB: { id: 't2', label: 'Team 2' },
            isBye: false,
            winnerId: null,
          },
          {
            id: 'r1-m2',
            roundIndex: 0,
            matchIndex: 1,
            participantA: { id: 't3', label: 'Team 3' },
            participantB: { id: 't4', label: 'Team 4' },
            isBye: false,
            winnerId: null,
          },
        ],
      },
      {
        roundIndex: 1,
        name: 'Chung kết',
        matches: [
          {
            id: 'r2-m1',
            roundIndex: 1,
            matchIndex: 0,
            participantA: null,
            participantB: null,
            isBye: false,
            winnerId: null,
          },
        ],
      },
    ],
    champion: null,
    createdAt: '2026-11-26T09:10:11.000Z',
    updatedAt: '2026-11-26T09:10:11.000Z',
    ...overrides,
  };
}

describe('bracketUi', () => {
  it('derives match status for bye, pending, ready, and completed matches', () => {
    const byeMatch: BracketMatch = {
      id: 'r1-m1',
      roundIndex: 0,
      matchIndex: 0,
      participantA: { id: 't1', label: 'Team 1' },
      participantB: null,
      isBye: true,
      winnerId: 't1',
    };
    const pendingMatch: BracketMatch = {
      id: 'r2-m1',
      roundIndex: 1,
      matchIndex: 0,
      participantA: { id: 't1', label: 'Team 1' },
      participantB: null,
      isBye: false,
      winnerId: null,
    };
    const readyMatch: BracketMatch = {
      id: 'r1-m2',
      roundIndex: 0,
      matchIndex: 1,
      participantA: { id: 't2', label: 'Team 2' },
      participantB: { id: 't3', label: 'Team 3' },
      isBye: false,
      winnerId: null,
    };
    const completedMatch: BracketMatch = {
      ...readyMatch,
      winnerId: 't2',
    };

    expect(getBracketMatchStatus(byeMatch)).toBe('bye');
    expect(getBracketMatchStatus(pendingMatch)).toBe('pending');
    expect(getBracketMatchStatus(readyMatch)).toBe('ready');
    expect(getBracketMatchStatus(completedMatch)).toBe('completed');
  });

  it('formats slot labels for participants, bye slots, and pending slots', () => {
    const byeMatch: BracketMatch = {
      id: 'r1-m1',
      roundIndex: 0,
      matchIndex: 0,
      participantA: { id: 't1', label: 'Team 1' },
      participantB: null,
      isBye: true,
      winnerId: 't1',
    };
    const pendingMatch: BracketMatch = {
      id: 'r2-m1',
      roundIndex: 1,
      matchIndex: 0,
      participantA: null,
      participantB: null,
      isBye: false,
      winnerId: null,
    };

    const byeSideAMatch: BracketMatch = {
      id: 'r1-m2',
      roundIndex: 0,
      matchIndex: 1,
      participantA: null,
      participantB: { id: 't2', label: 'Team 2' },
      isBye: true,
      winnerId: 't2',
    };

    expect(getBracketSlotLabel(byeMatch.participantA, byeMatch, 'A')).toBe(
      'Team 1',
    );
    expect(getBracketSlotLabel(byeMatch.participantB, byeMatch, 'B')).toBe(
      'Miễn đấu (Bye)',
    );
    expect(getBracketSlotLabel(byeSideAMatch.participantA, byeSideAMatch, 'A')).toBe(
      'Miễn đấu (Bye)',
    );
    expect(getBracketSlotLabel(byeSideAMatch.participantB, byeSideAMatch, 'B')).toBe(
      'Team 2',
    );
    expect(getBracketSlotLabel(null, pendingMatch, 'A')).toBe('Chờ kết quả');
  });

  it('builds distinct live-region announcements with timestamps and degrades gracefully on invalid dates', () => {
    expect(getBracketAnnouncementText({ status: 'empty', data: null })).toBe(
      '',
    );
    expect(
      getBracketAnnouncementText({ status: 'malformed', data: null }),
    ).toBe('');

    const created = makeBracketState();
    expect(
      getBracketAnnouncementText({ status: 'ok', data: created }, 'UTC'),
    ).toBe('Đã tạo bảng đấu 4 đội/người lúc 09:10:11.');

    const inProgress = makeBracketState({
      updatedAt: '2026-11-26T09:12:30.000Z',
      rounds: [
        {
          ...created.rounds[0]!,
          matches: [
            { ...created.rounds[0]!.matches[0]!, winnerId: 't1' },
            created.rounds[0]!.matches[1]!,
          ],
        },
        created.rounds[1]!,
      ],
    });
    expect(
      getBracketAnnouncementText({ status: 'ok', data: inProgress }, 'UTC'),
    ).toBe('Đã cập nhật bảng đấu (1/3 trận) lúc 09:12:30.');

    const championStateA = makeBracketState({
      champion: { id: 't1', label: 'Team 1' },
      updatedAt: '2026-11-26T09:15:00.000Z',
    });
    const championStateB = makeBracketState({
      champion: { id: 't1', label: 'Team 1' },
      updatedAt: '2026-11-26T09:15:05.000Z',
    });
    const textA = getBracketAnnouncementText(
      { status: 'ok', data: championStateA },
      'UTC',
    );
    const textB = getBracketAnnouncementText(
      { status: 'ok', data: championStateB },
      'UTC',
    );
    expect(textA).toBe('Nhà vô địch bảng đấu: Team 1 lúc 09:15:00.');
    expect(textB).toBe('Nhà vô địch bảng đấu: Team 1 lúc 09:15:05.');
    expect(textA).not.toBe(textB);

    const badDateState = makeBracketState({
      champion: { id: 't1', label: 'Team 1' },
      updatedAt: 'not-a-date',
    });
    expect(
      getBracketAnnouncementText({ status: 'ok', data: badDateState }),
    ).toBe('Nhà vô địch bảng đấu: Team 1.');
  });
});
