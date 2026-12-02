import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { generateKnockoutBracket } from './bracketEngine.ts';
import {
  BracketServiceError,
  clearRoomBracket,
  saveRoomBracket,
} from './bracketService.ts';
import { toBracketJson } from './schemas.ts';
import type { BracketState } from './types.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

function makeBracketState(): BracketState {
  const res = generateKnockoutBracket({
    mode: 'teams',
    participants: [
      { id: 't1', label: 'Team 1' },
      { id: 't2', label: 'Team 2' },
    ],
    randomInt: (max) => max - 1,
    now: () => '2026-11-26T10:00:00.000Z',
  });
  if (!res.ok) {
    throw new Error(res.message);
  }
  return res.data;
}

describe('bracketService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid room codes without calling Supabase', async () => {
    await expect(
      saveRoomBracket('000000', makeBracketState()),
    ).rejects.toBeInstanceOf(BracketServiceError);
    await expect(clearRoomBracket('INVALID')).rejects.toBeInstanceOf(
      BracketServiceError,
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('rejects invalid BracketState without calling Supabase', async () => {
    const invalidState = {
      ...makeBracketState(),
      bracketSize: 3,
    } as unknown as BracketState;

    await expect(saveRoomBracket('GAME24', invalidState)).rejects.toMatchObject(
      {
        name: 'BracketServiceError',
        appError: {
          title: 'Dữ liệu bảng đấu không hợp lệ',
        },
      },
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('saveRoomBracket updates rooms.bracket and returns mapped Room', async () => {
    const state = makeBracketState();
    const jsonPayload = toBracketJson(state);

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        code: 'GAME24',
        host: 'u1',
        game: 'valorant',
        teams: null,
        bracket: jsonPayload,
        last: null,
        created_at: '2026-11-26T08:00:00.000Z',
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

    const room = await saveRoomBracket('game24', state);

    expect(fromMock).toHaveBeenCalledWith('rooms');
    expect(updateMock).toHaveBeenCalledWith({ bracket: jsonPayload });
    expect(eqMock).toHaveBeenCalledWith('code', 'GAME24');
    expect(room.bracket).toEqual(jsonPayload);
  });

  it('clearRoomBracket updates rooms.bracket to null and returns mapped Room', async () => {
    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        code: 'GAME24',
        host: 'u1',
        game: 'valorant',
        teams: null,
        bracket: null,
        last: null,
        created_at: '2026-11-26T08:00:00.000Z',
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

    const room = await clearRoomBracket('game24');

    expect(updateMock).toHaveBeenCalledWith({ bracket: null });
    expect(eqMock).toHaveBeenCalledWith('code', 'GAME24');
    expect(room.bracket).toBeNull();
  });

  it('throws Vietnamese BracketServiceError when non-host RLS returns 0 rows (data: null)', async () => {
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
      saveRoomBracket('GAME24', makeBracketState()),
    ).rejects.toMatchObject({
      name: 'BracketServiceError',
      appError: {
        title: 'Không thể lưu bảng đấu',
      },
    });

    await expect(clearRoomBracket('GAME24')).rejects.toMatchObject({
      name: 'BracketServiceError',
      appError: {
        title: 'Không thể xóa bảng đấu',
      },
    });
  });

  it('maps database/network errors to Vietnamese AppError', async () => {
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
      saveRoomBracket('GAME24', makeBracketState()),
    ).rejects.toMatchObject({
      name: 'BracketServiceError',
      appError: {
        title: 'Không có quyền thao tác',
      },
    });

    await expect(clearRoomBracket('GAME24')).rejects.toMatchObject({
      name: 'BracketServiceError',
      appError: {
        title: 'Mất kết nối máy chủ',
      },
    });
  });
});
