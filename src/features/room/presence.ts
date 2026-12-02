import { z } from 'zod';
import { stripLoneSurrogates } from '../../lib/text.ts';
import { NICKNAME_MAX } from '../auth/schemas.ts';
import type { OnlineUser } from './types.ts';

export type RawPresenceState = Readonly<Record<string, readonly unknown[]>>;

const presenceEntrySchema = z.object({
  nickname: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(NICKNAME_MAX)),
  joinedAt: z.string().transform(stripLoneSurrogates).optional(),
});

export interface PresenceTrackPayload {
  readonly nickname: string;
  readonly joinedAt: string;
}

function pickEarliestJoinedAt(current: string, candidate: string): string {
  if (!candidate) {
    return current;
  }
  if (!current) {
    return candidate;
  }
  return candidate < current ? candidate : current;
}

export function mapPresenceStateToUsers(
  state: RawPresenceState,
  hostId: string,
  currentUserId: string,
): OnlineUser[] {
  const users: OnlineUser[] = [];

  for (const [userId, entries] of Object.entries(state)) {
    if (!userId || !Array.isArray(entries) || entries.length === 0) {
      continue;
    }

    let resolvedNickname = '';
    let earliestJoinedAt = '';

    for (const entry of entries) {
      const parsed = presenceEntrySchema.safeParse(entry);
      if (!parsed.success) {
        continue;
      }
      resolvedNickname = parsed.data.nickname;
      earliestJoinedAt = pickEarliestJoinedAt(
        earliestJoinedAt,
        parsed.data.joinedAt?.trim() ?? '',
      );
    }

    if (!resolvedNickname) {
      continue;
    }

    users.push({
      userId,
      nickname: resolvedNickname,
      joinedAt: earliestJoinedAt,
      isHost: userId === hostId,
      isSelf: userId === currentUserId,
    });
  }

  users.sort((a, b) => {
    if (a.isHost !== b.isHost) {
      return a.isHost ? -1 : 1;
    }
    const byName = a.nickname.localeCompare(b.nickname, 'vi');
    if (byName !== 0) {
      return byName;
    }
    return a.userId.localeCompare(b.userId);
  });

  return users;
}
