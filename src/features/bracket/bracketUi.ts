import { formatAnnouncementTime } from '../../lib/text.ts';
import type {
  BracketMatch,
  BracketMatchStatus,
  BracketParticipant,
  MatchSlotSide,
  ParsedBracketStateResult,
} from './types.ts';

export function getBracketMatchStatus(match: BracketMatch): BracketMatchStatus {
  if (match.isBye) {
    return 'bye';
  }
  if (!match.participantA || !match.participantB) {
    return 'pending';
  }
  if (match.winnerId !== null) {
    return 'completed';
  }
  return 'ready';
}

export function getBracketSlotLabel(
  participant: BracketParticipant | null,
  match: BracketMatch,
  _side: MatchSlotSide,
): string {
  if (participant) {
    return participant.label;
  }
  if (match.isBye) {
    return 'Miễn đấu (Bye)';
  }
  return 'Chờ kết quả';
}

export function getBracketAnnouncementText(
  parsedBracket: ParsedBracketStateResult,
  timeZone?: string,
): string {
  if (parsedBracket.status !== 'ok') {
    return '';
  }

  const { data } = parsedBracket;
  const timeLabel = formatAnnouncementTime(data.updatedAt, timeZone);
  const timeSuffix = timeLabel ? ` lúc ${timeLabel}` : '';

  if (data.champion) {
    return `Nhà vô địch bảng đấu: ${data.champion.label}${timeSuffix}.`;
  }

  let totalPlayable = 0;
  let completedPlayable = 0;
  for (const round of data.rounds) {
    for (const match of round.matches) {
      if (!match.isBye) {
        totalPlayable += 1;
        if (match.winnerId !== null) {
          completedPlayable += 1;
        }
      }
    }
  }

  if (completedPlayable === 0) {
    return `Đã tạo bảng đấu ${data.participantCount} đội/người${timeSuffix}.`;
  }

  return `Đã cập nhật bảng đấu (${completedPlayable}/${totalPlayable} trận)${timeSuffix}.`;
}
