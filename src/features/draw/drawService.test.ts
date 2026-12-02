import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import {
  clearRoomLast,
  DrawServiceError,
  saveRoomDrawResult,
} from './drawService.ts';
import { toDrawResultJson } from './schemas.ts';
import type { DrawResult } from './types.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

function makeDrawResult(): DrawResult {
  return {
    version: 1,
    kind: 'draw_one',
    source: 'room',
    winner: { id: 'u1', label: 'An' },
    candidateCount: 4,
    createdAt: '2026-11-26T08:40:00.000Z',
  };
}

describe('drawService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid room code without calling Supabase', async () => {
    await expect(
      saveRoomDrawResult('000000', makeDrawResult()),
    ).rejects.toBeInstanceOf(DrawServiceError);
    await expect(clearRoomLast('INVALID')).rejects.toBeInstanceOf(
      DrawServiceError,
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('saveRoomDrawResult updates rooms.last and returns mapped Room on host match', async () => {
    const result = makeDrawResult();
    const jsonPayload = toDrawResultJson(result);

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        code: 'GAME24',
        host: 'u1',
        game: 'cs2',
        teams: null,
        bracket: null,
        last: jsonPayload,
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

    const room = await saveRoomDrawResult('game24', result);

    expect(fromMock).toHaveBeenCalledWith('rooms');
    expect(updateMock).toHaveBeenCalledWith({ last: jsonPayload });
    expect(eqMock).toHaveBeenCalledWith('code', 'GAME24');
    expect(room.last).toEqual(jsonPayload);
  });

  it('throws Vietnamese DrawServiceError when non-host RLS returns 0 rows (data: null)', async () => {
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
      saveRoomDrawResult('GAME24', makeDrawResult()),
    ).rejects.toMatchObject({
      name: 'DrawServiceError',
      appError: {
        title: 'Không thể lưu kết quả bốc thăm',
      },
    });

    await expect(clearRoomLast('GAME24')).rejects.toMatchObject({
      name: 'DrawServiceError',
      appError: {
        title: 'Không thể xóa kết quả bốc thăm',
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
      saveRoomDrawResult('GAME24', makeDrawResult()),
    ).rejects.toMatchObject({
      name: 'DrawServiceError',
      appError: {
        title: 'Không có quyền thao tác',
      },
    });

    await expect(clearRoomLast('GAME24')).rejects.toMatchObject({
      name: 'DrawServiceError',
      appError: {
        title: 'Mất kết nối máy chủ',
      },
    });
  });
});
