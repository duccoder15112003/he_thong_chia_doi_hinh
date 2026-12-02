import { type RandomOptions, shuffleArray } from '../../lib/random.ts';
import { sliceCodePoints, stripLoneSurrogates } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import { TEAM_MEMBER_NICKNAME_MAX, teamCountSchema } from './schemas.ts';
import type { Team, TeamMember, TeamSplitResult } from './types.ts';

export interface SplitTeamsOptions extends RandomOptions {
  readonly now?: () => string;
}

export function normalizeTeamParticipants(
  users: readonly Pick<OnlineUser, 'userId' | 'nickname'>[],
): TeamMember[] {
  const seenUserIds = new Set<string>();
  const participants: TeamMember[] = [];

  for (const user of users) {
    const userId = stripLoneSurrogates(user.userId).trim();
    const cleanNickname = stripLoneSurrogates(user.nickname).trim();
    if (!userId || !cleanNickname || seenUserIds.has(userId)) {
      continue;
    }

    seenUserIds.add(userId);
    participants.push({
      userId,
      nickname: sliceCodePoints(cleanNickname, TEAM_MEMBER_NICKNAME_MAX),
    });
  }

  return participants;
}

export function splitUsersIntoTeams(
  users: readonly Pick<OnlineUser, 'userId' | 'nickname'>[],
  teamCount: number,
  options?: SplitTeamsOptions,
): TeamSplitResult {
  const parsedCount = teamCountSchema.safeParse(teamCount);
  if (!parsedCount.success) {
    return {
      ok: false,
      message:
        parsedCount.error.issues[0]?.message ?? 'Số lượng team không hợp lệ.',
    };
  }

  const targetCount = parsedCount.data;
  const participants = normalizeTeamParticipants(users);

  if (participants.length === 0) {
    return {
      ok: false,
      message: 'Chưa có người chơi nào đang online để chia team.',
    };
  }

  if (participants.length < targetCount) {
    return {
      ok: false,
      message: `Cần ít nhất ${targetCount} người đang online để chia thành ${targetCount} team (hiện có ${participants.length} người).`,
    };
  }

  const shuffled = shuffleArray(participants, options);
  const buckets: TeamMember[][] = Array.from(
    { length: targetCount },
    () => [],
  );

  // Round-robin after Fisher-Yates shuffle ensures sizes differ by at most 1 and none are empty.
  shuffled.forEach((member, index) => {
    const bucket = buckets[index % targetCount];
    if (bucket) {
      bucket.push(member);
    }
  });

  const teams: Team[] = buckets.map((members, index) => ({
    id: `team-${index + 1}`,
    name: `Team ${index + 1}`,
    members,
  }));

  const createdAt = options?.now ? options.now() : new Date().toISOString();

  return {
    ok: true,
    data: {
      version: 1,
      teamCount: targetCount,
      createdAt,
      teams,
    },
  };
}
