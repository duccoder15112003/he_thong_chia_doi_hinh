import { describe, expect, it } from 'vitest';
import {
  buildFilterSelectorOptions,
  formatGameRandomAnnouncement,
  getGameRandomLiveAnnouncement,
} from './gameDataUi.ts';
import type { GameRandomResult } from './types.ts';

describe('gameDataUi', () => {
  it('buildFilterSelectorOptions prepends "all" option', () => {
    expect(
      buildFilterSelectorOptions(['Đấu sĩ', 'Pháp sư'], 'Tất cả vai trò'),
    ).toEqual([
      { value: 'all', label: 'Tất cả vai trò' },
      { value: 'Đấu sĩ', label: 'Đấu sĩ' },
      { value: 'Pháp sư', label: 'Pháp sư' },
    ]);
  });

  it('formats room and local live-region announcements with HH:mm:ss timestamps', () => {
    const roomResultA: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'lmht',
      mode: 'both',
      character: { id: 'lmht-ahri', name: 'Ahri', role: 'Pháp sư' },
      items: [
        {
          id: 'lmht-item-ludens-companion',
          name: "Luden's Companion",
          category: 'Huyền thoại — Pháp sư',
        },
      ],
      mapName: null,
      createdAt: '2026-11-26T09:10:11.000Z',
    };
    const roomResultB: GameRandomResult = {
      ...roomResultA,
      createdAt: '2026-11-26T09:10:19.000Z',
    };

    const textA = formatGameRandomAnnouncement(roomResultA, 'room', 'UTC');
    const textB = formatGameRandomAnnouncement(roomResultB, 'room', 'UTC');

    expect(textA).toBe(
      "Kết quả từ chủ phòng (LMHT): Ahri (Pháp sư) · 1 trang bị: Luden's Companion lúc 09:10:11.",
    );
    expect(textB).toBe(
      "Kết quả từ chủ phòng (LMHT): Ahri (Pháp sư) · 1 trang bị: Luden's Companion lúc 09:10:19.",
    );
    expect(textA).not.toBe(textB);

    const localCs2: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'cs2',
      mode: 'both',
      character: { id: 'cs2-sas', name: 'SAS', role: 'CT', side: 'CT' },
      items: [{ id: 'cs2-item-awp', name: 'AWP', category: 'Sniper', side: 'CT/T' }],
      mapName: 'Mirage',
      createdAt: '2026-11-26T12:34:56.000Z',
    };

    expect(formatGameRandomAnnouncement(localCs2, 'local', 'UTC')).toBe(
      'Kết quả cục bộ (CS2): SAS (CT) · 1 trang bị: AWP · Bản đồ: Mirage lúc 12:34:56.',
    );
  });

  it('getGameRandomLiveAnnouncement handles empty/other_feature/malformed and picks newest of room vs local', () => {
    expect(
      getGameRandomLiveAnnouncement({ status: 'empty', data: null }, null),
    ).toBe('');
    expect(
      getGameRandomLiveAnnouncement(
        { status: 'other_feature', data: null },
        null,
      ),
    ).toBe('');
    expect(
      getGameRandomLiveAnnouncement({ status: 'malformed', data: null }, null),
    ).toBe('');

    const olderRoom: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'valorant',
      mode: 'character',
      character: { id: 'val-jett', name: 'Jett', role: 'Duelist' },
      items: [],
      mapName: null,
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    const newerLocal: GameRandomResult = {
      version: 1,
      kind: 'game_random',
      gameId: 'valorant',
      mode: 'character',
      character: { id: 'val-hush', name: 'Hush', role: 'Duelist' },
      items: [],
      mapName: null,
      createdAt: '2026-11-26T08:05:00.000Z',
    };

    expect(
      getGameRandomLiveAnnouncement(
        { status: 'ok', data: olderRoom },
        newerLocal,
        'UTC',
      ),
    ).toBe('Kết quả cục bộ (Valorant): Hush (Duelist) lúc 08:05:00.');

    const newerRoom: GameRandomResult = {
      ...olderRoom,
      createdAt: '2026-11-26T08:10:00.000Z',
    };

    expect(
      getGameRandomLiveAnnouncement(
        { status: 'ok', data: newerRoom },
        newerLocal,
        'UTC',
      ),
    ).toBe('Kết quả từ chủ phòng (Valorant): Jett (Duelist) lúc 08:10:00.');
  });
});
