import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import { toTeamsJson } from './schemas.ts';
import {
  clearRoomTeams,
  saveRoomTeams,
  TeamsServiceError,
} from './teamsService.ts';
import type { TeamsState } from './types.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

function makeTeamsState(): TeamsState {
  return {
    version: 1,
    teamCount: 2,
    createdAt: '2026-11-26T08:30:00.000Z',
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

describe('teamsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid room code without calling Supabase', async () => {
    await expect(saveRoomTeams('000000', makeTeamsState())).rejects.toBeInstanceOf(
      TeamsServiceError,
    );
    await expect(clearRoomTeams('INVALID')).rejects.toBeInstanceOf(
      TeamsServiceError,
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('saveRoomTeams updates rooms.teams and returns mapped Room on host match', async () => {
    const state = makeTeamsState();
    const jsonPayload = toTeamsJson(state);

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        code: 'GAME24',
        host: 'u1',
        game: 'valorant',
        teams: jsonPayload,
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

    const room = await saveRoomTeams('game24', state);

    expect(fromMock).toHaveBeenCalledWith('rooms');
    expect(updateMock).toHaveBeenCalledWith({ teams: jsonPayload });
    expect(eqMock).toHaveBeenCalledWith('code', 'GAME24');
    expect(room.teams).toEqual(jsonPayload);
  });

  it('throws Vietnamese TeamsServiceError when non-host RLS returns 0 rows (data: null)', async () => {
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
      saveRoomTeams('GAME24', makeTeamsState()),
    ).rejects.toMatchObject({
      name: 'TeamsServiceError',
      appError: {
        title: 'Không thể lưu kết quả chia team',
      },
    });

    await expect(clearRoomTeams('GAME24')).rejects.toMatchObject({
      name: 'TeamsServiceError',
      appError: {
        title: 'Không thể xóa kết quả chia team',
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
      saveRoomTeams('GAME24', makeTeamsState()),
    ).rejects.toMatchObject({
      name: 'TeamsServiceError',
      appError: {
        title: 'Không có quyền thao tác',
      },
    });

    await expect(clearRoomTeams('GAME24')).rejects.toMatchObject({
      name: 'TeamsServiceError',
      appError: {
        title: 'Mất kết nối máy chủ',
      },
    });
  });
});
