import { formatAnnouncementTime } from '../../lib/text.ts';
import type { ParsedTeamsStateResult } from './types.ts';

export function getTeamsAnnouncementText(
  parsedTeams: ParsedTeamsStateResult,
  timeZone?: string,
): string {
  if (parsedTeams.status !== 'ok') {
    return '';
  }

  const totalMembers = parsedTeams.data.teams.reduce(
    (sum, team) => sum + team.members.length,
    0,
  );
  const timeLabel = formatAnnouncementTime(parsedTeams.data.createdAt, timeZone);
  const timeSuffix = timeLabel ? ` lúc ${timeLabel}` : '';
  return `Đã cập nhật kết quả chia ${totalMembers} người vào ${parsedTeams.data.teamCount} team${timeSuffix}.`;
}
