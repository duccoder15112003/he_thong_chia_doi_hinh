import type { SelectorOptionData } from '@astryxdesign/core/Selector';
import { formatAnnouncementTime } from '../../lib/text.ts';
import { getGameLabel } from '../room/games.ts';
import type {
  GameRandomResult,
  ParsedRoomGameRandomResult,
} from './types.ts';

export function buildFilterSelectorOptions(
  values: readonly string[],
  allLabel: string,
): SelectorOptionData[] {
  return [
    { value: 'all', label: allLabel },
    ...values.map((value) => ({ value, label: value })),
  ];
}

export function formatGameRandomAnnouncement(
  result: GameRandomResult,
  scope: 'room' | 'local',
  timeZone?: string,
): string {
  const scopePrefix =
    scope === 'room' ? 'Kết quả từ chủ phòng' : 'Kết quả cục bộ';
  const gameLabel = getGameLabel(result.gameId);
  const parts: string[] = [];

  if (result.character) {
    parts.push(`${result.character.name} (${result.character.role})`);
  }
  if (result.items.length > 0) {
    const itemNames = result.items.map((item) => item.name).join(', ');
    parts.push(`${result.items.length} trang bị: ${itemNames}`);
  }
  if (result.mapName) {
    parts.push(`Bản đồ: ${result.mapName}`);
  }

  const timeLabel = formatAnnouncementTime(result.createdAt, timeZone);
  const timeSuffix = timeLabel ? ` lúc ${timeLabel}` : '';
  const summary = parts.length > 0 ? parts.join(' · ') : 'Đã cập nhật';

  return `${scopePrefix} (${gameLabel}): ${summary}${timeSuffix}.`;
}

export function getGameRandomLiveAnnouncement(
  parsedRoomRandom: ParsedRoomGameRandomResult,
  localRandom: GameRandomResult | null,
  timeZone?: string,
): string {
  const roomTs =
    parsedRoomRandom.status === 'ok'
      ? Date.parse(parsedRoomRandom.data.createdAt)
      : Number.NaN;
  const localTs = localRandom ? Date.parse(localRandom.createdAt) : Number.NaN;

  if (localRandom && parsedRoomRandom.status === 'ok') {
    if (!Number.isNaN(localTs) && !Number.isNaN(roomTs)) {
      return localTs >= roomTs
        ? formatGameRandomAnnouncement(localRandom, 'local', timeZone)
        : formatGameRandomAnnouncement(
            parsedRoomRandom.data,
            'room',
            timeZone,
          );
    }
    return formatGameRandomAnnouncement(localRandom, 'local', timeZone);
  }

  if (localRandom) {
    return formatGameRandomAnnouncement(localRandom, 'local', timeZone);
  }

  if (parsedRoomRandom.status === 'ok') {
    return formatGameRandomAnnouncement(parsedRoomRandom.data, 'room', timeZone);
  }

  return '';
}
