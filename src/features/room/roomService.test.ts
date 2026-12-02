import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import {
  createRoom,
  fetchRoom,
  MAX_CREATE_ROOM_ATTEMPTS,
  RoomServiceError,
  updateRoomGame,
} from './roomService.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

function makeRoomRow(overrides: Partial<{
  code: string;
  host: string;
  game: string;
}> = {}) {
  return {
    code: overrides.code ?? 'GAME24',
    host: overrides.host ?? 'user-host-1',
    game: overrides.game ?? 'lien-quan',
    teams: null,
    bracket: null,
    last: null,
    created_at: '2026-11-26T08:00:00.000Z',
  };
}

describe('roomService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createRoom retries on Postgres 23505 collision and succeeds on subsequent attempt', async () => {
    const singleMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: '23505', message: 'duplicate key value' },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: '23505', message: 'duplicate key value' },
      })
      .mockResolvedValueOnce({
        data: makeRoomRow({ code: 'AB23CD', game: 'valorant' }),
        error: null,
      });

    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    const room = await createRoom('valorant', 'user-host-1');

    expect(insertMock).toHaveBeenCalledTimes(3);
    expect(room).toEqual({
      code: 'AB23CD',
      host: 'user-host-1',
      game: 'valorant',
      teams: null,
      bracket: null,
      last: null,
      createdAt: '2026-11-26T08:00:00.000Z',
    });
  });

  it('createRoom fails with Vietnamese RoomServiceError after 5 consecutive 23505 collisions', async () => {
    const singleMock = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value' },
    });
    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    await expect(createRoom('cs2', 'user-host-1')).rejects.toMatchObject({
      name: 'RoomServiceError',
      appError: {
        title: 'Không thể tạo mã phòng',
      },
    });
    expect(insertMock).toHaveBeenCalledTimes(MAX_CREATE_ROOM_ATTEMPTS);
  });

  it('createRoom does not retry on non-23505 errors such as 42501', async () => {
    const singleMock = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'new row violates row-level security policy' },
    });
    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    await expect(createRoom('lmht', 'user-host-1')).rejects.toBeInstanceOf(
      RoomServiceError,
    );
    expect(insertMock).toHaveBeenCalledTimes(1);
  });

  it('fetchRoom returns null for invalid codes without querying Supabase', async () => {
    const room = await fetchRoom('000000');
    expect(room).toBeNull();
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('fetchRoom returns null when room does not exist and maps valid room row', async () => {
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: makeRoomRow({ code: 'GAME24' }),
        error: null,
      });

    const eqMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const selectMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ select: selectMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    expect(await fetchRoom('ZZZZZZ')).toBeNull();
    expect(await fetchRoom('game24')).toEqual({
      code: 'GAME24',
      host: 'user-host-1',
      game: 'lien-quan',
      teams: null,
      bracket: null,
      last: null,
      createdAt: '2026-11-26T08:00:00.000Z',
    });
    expect(eqMock).toHaveBeenLastCalledWith('code', 'GAME24');
  });

  it('updateRoomGame throws RoomServiceError when 0 rows match (RLS guard)', async () => {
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

    await expect(updateRoomGame('GAME24', 'cs2')).rejects.toMatchObject({
      name: 'RoomServiceError',
      appError: {
        title: 'Không thể cập nhật phòng',
      },
    });
  });
});
