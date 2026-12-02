import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import {
  clearRoomGameRandom,
  GameDataServiceError,
  saveRoomGameRandom,
} from './gameDataService.ts';
import { toGameRandomJson } from './schemas.ts';
import type { GameRandomResult } from './types.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

function makeGameRandomResult(): GameRandomResult {
  return {
    version: 1,
    kind: 'game_random',
    gameId: 'lien-quan',
    mode: 'both',
    character: {
      id: 'lq-florentino',
      name: 'Florentino',
      role: 'Đấu sĩ',
    },
    items: [
      {
        id: 'lq-item-thuong-longinus',
        name: 'Thương Longinus',
        category: 'Công vật lý',
      },
    ],
    mapName: null,
    createdAt: '2026-11-26T15:00:00.000Z',
  };
}

describe('gameDataService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid room code without calling Supabase', async () => {
    await expect(
      saveRoomGameRandom('000000', makeGameRandomResult()),
    ).rejects.toBeInstanceOf(GameDataServiceError);
    await expect(clearRoomGameRandom('INVALID')).rejects.toBeInstanceOf(
      GameDataServiceError,
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('saveRoomGameRandom updates rooms.last and returns mapped Room on host match', async () => {
    const result = makeGameRandomResult();
    const jsonPayload = toGameRandomJson(result);

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        code: 'GAME24',
        host: 'u1',
        game: 'lien-quan',
        teams: null,
        bracket: null,
        last: jsonPayload,
        created_at: '2026-11-26T14:00:00.000Z',
      },
      error: null,
    });
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const updateMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ update: updateMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    const room = await saveRoomGameRandom('game24', result);

    expect(fromMock).toHaveBeenCalledWith('rooms');
    expect(updateMock).toHaveBeenCalledWith({ last: jsonPayload });
    expect(eqMock).toHaveBeenCalledWith('code', 'GAME24');
    expect(room.last).toEqual(jsonPayload);
  });

  it('throws Vietnamese GameDataServiceError when non-host RLS returns 0 rows (data: null)', async () => {
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValue({ data: null, error: null });
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const updateMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ update: updateMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    await expect(
      saveRoomGameRandom('GAME24', makeGameRandomResult()),
    ).rejects.toMatchObject({
      name: 'GameDataServiceError',
      appError: {
        title: 'Không thể lưu kết quả random',
      },
    });

    await expect(clearRoomGameRandom('GAME24')).rejects.toMatchObject({
      name: 'GameDataServiceError',
      appError: {
        title: 'Không thể xóa kết quả random',
      },
    });
  });

  it('maps database and network errors to Vietnamese AppError', async () => {
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: '42501', message: 'permission denied' },
      })
      .mockRejectedValueOnce(new Error('Failed to fetch'));
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const updateMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ update: updateMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    await expect(
      saveRoomGameRandom('GAME24', makeGameRandomResult()),
    ).rejects.toMatchObject({
      name: 'GameDataServiceError',
      appError: {
        title: 'Không có quyền thao tác',
      },
    });

    await expect(clearRoomGameRandom('GAME24')).rejects.toMatchObject({
      name: 'GameDataServiceError',
      appError: {
        title: 'Mất kết nối máy chủ',
      },
    });
  });
});
