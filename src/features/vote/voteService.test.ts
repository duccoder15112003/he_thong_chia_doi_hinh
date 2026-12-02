import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabaseClient } from '../../lib/supabase.ts';
import {
  addSlot,
  castVote,
  deleteSlot,
  fetchRoomVotesState,
  removeVote,
  VoteServiceError,
} from './voteService.ts';

vi.mock('../../lib/supabase.ts', () => ({
  getSupabaseClient: vi.fn(),
}));

const mockedGetSupabaseClient = vi.mocked(getSupabaseClient);

describe('voteService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchRoomVotesState throws VoteServiceError on invalid room code without querying Supabase', async () => {
    await expect(fetchRoomVotesState('000000')).rejects.toBeInstanceOf(
      VoteServiceError,
    );
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it('fetchRoomVotesState skips votes query when room has no slots', async () => {
    const secondOrderMock = vi.fn().mockResolvedValue({ data: [], error: null });
    const firstOrderMock = vi.fn(() => ({ order: secondOrderMock }));
    const eqMock = vi.fn(() => ({ order: firstOrderMock }));
    const selectMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ select: selectMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    const result = await fetchRoomVotesState('game24');

    expect(result).toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(1);
    expect(fromMock).toHaveBeenCalledWith('slots');
    expect(eqMock).toHaveBeenCalledWith('room', 'GAME24');
  });

  it('fetchRoomVotesState maps slots and marks votedByMe from own votes query', async () => {
    const slotRows = [
      {
        id: 'slot-1',
        room: 'GAME24',
        label: '20:00 Tối thứ 6',
        n: 2,
        created_at: '2026-11-26T08:00:00.000Z',
      },
      {
        id: 'slot-2',
        room: 'GAME24',
        label: '21:00 Tối thứ 7',
        n: 1,
        created_at: '2026-11-26T08:01:00.000Z',
      },
    ];

    const secondOrderMock = vi
      .fn()
      .mockResolvedValue({ data: slotRows, error: null });
    const firstOrderMock = vi.fn(() => ({ order: secondOrderMock }));
    const eqMock = vi.fn(() => ({ order: firstOrderMock }));
    const slotsSelectMock = vi.fn(() => ({ eq: eqMock }));

    const inMock = vi
      .fn()
      .mockResolvedValue({ data: [{ slot: 'slot-2' }], error: null });
    const votesSelectMock = vi.fn(() => ({ in: inMock }));

    const fromMock = vi.fn((table: string) => {
      if (table === 'slots') {
        return { select: slotsSelectMock };
      }
      return { select: votesSelectMock };
    });

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    const result = await fetchRoomVotesState('GAME24');

    expect(inMock).toHaveBeenCalledWith('slot', ['slot-1', 'slot-2']);
    expect(result).toEqual([
      {
        id: 'slot-1',
        room: 'GAME24',
        label: '20:00 Tối thứ 6',
        n: 2,
        createdAt: '2026-11-26T08:00:00.000Z',
        votedByMe: false,
      },
      {
        id: 'slot-2',
        room: 'GAME24',
        label: '21:00 Tối thứ 7',
        n: 1,
        createdAt: '2026-11-26T08:01:00.000Z',
        votedByMe: true,
      },
    ]);
  });

  it('addSlot trims label, inserts with n = 0, and maps 23514 max-20 trigger error', async () => {
    const createdRow = {
      id: 'slot-new',
      room: 'GAME24',
      label: '20:30 Chủ nhật',
      n: 0,
      created_at: '2026-11-26T08:05:00.000Z',
    };
    const singleMock = vi
      .fn()
      .mockResolvedValueOnce({ data: createdRow, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: '23514',
          message: 'Room GAME24 has reached the maximum of 20 slots',
        },
      });
    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    const created = await addSlot('game24', '  20:30 Chủ nhật  ', 3);
    expect(insertMock).toHaveBeenCalledWith({
      room: 'GAME24',
      label: '20:30 Chủ nhật',
      n: 0,
    });
    expect(created.votedByMe).toBe(false);

    await expect(addSlot('GAME24', '21:00', 19)).rejects.toMatchObject({
      name: 'VoteServiceError',
      appError: {
        title: 'Đã đạt giới hạn khung giờ',
      },
    });
  });

  it('castVote handles 23505 idempotently and surfaces 23503 deleted slot error', async () => {
    const insertMock = vi
      .fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({
        error: { code: '23505', message: 'duplicate key value' },
      })
      .mockResolvedValueOnce({
        error: { code: '23503', message: 'violates foreign key constraint' },
      });
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    expect(await castVote('slot-1')).toEqual({
      slotId: 'slot-1',
      votedByMe: true,
      changed: true,
    });

    expect(await castVote('slot-1')).toEqual({
      slotId: 'slot-1',
      votedByMe: true,
      changed: false,
    });

    await expect(castVote('slot-deleted')).rejects.toMatchObject({
      name: 'VoteServiceError',
      appError: {
        title: 'Khung giờ không còn tồn tại',
      },
    });
  });

  it('removeVote returns changed=true when deleted and changed=false when 0 rows match', async () => {
    const selectMock = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ slot: 'slot-1' }], error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const deleteMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ delete: deleteMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    expect(await removeVote('slot-1')).toEqual({
      slotId: 'slot-1',
      votedByMe: false,
      changed: true,
    });

    expect(await removeVote('slot-1')).toEqual({
      slotId: 'slot-1',
      votedByMe: false,
      changed: false,
    });
  });

  it('deleteSlot succeeds on host match and throws VoteServiceError on 0-row RLS block', async () => {
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 'slot-1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const deleteMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ delete: deleteMock }));

    mockedGetSupabaseClient.mockReturnValue({
      from: fromMock,
    } as unknown as ReturnType<typeof getSupabaseClient>);

    await expect(deleteSlot('slot-1')).resolves.toBeUndefined();
    await expect(deleteSlot('slot-1')).rejects.toMatchObject({
      name: 'VoteServiceError',
      appError: {
        title: 'Không thể xóa khung giờ',
      },
    });
  });
});
