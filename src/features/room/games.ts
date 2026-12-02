import { z } from 'zod';
import type { GameOption, SupportedGameId } from './types.ts';

export const GAME_OPTIONS: readonly GameOption[] = [
  {
    id: 'lien-quan',
    label: 'Liên Quân',
    description: 'Liên Quân Mobile (5v5)',
  },
  {
    id: 'lmht',
    label: 'LMHT',
    description: 'Liên Minh Huyền Thoại',
  },
  {
    id: 'valorant',
    label: 'Valorant',
    description: 'FPS chiến thuật 5v5',
  },
  {
    id: 'cs2',
    label: 'CS2',
    description: 'Counter-Strike 2',
  },
] as const;

export const supportedGameSchema = z.enum(
  ['lien-quan', 'lmht', 'valorant', 'cs2'],
  { error: 'Game được chọn không hợp lệ.' },
);

const GAME_LABEL_BY_ID: Readonly<Record<SupportedGameId, string>> = {
  'lien-quan': 'Liên Quân',
  lmht: 'LMHT',
  valorant: 'Valorant',
  cs2: 'CS2',
};

export function isSupportedGameId(value: string): value is SupportedGameId {
  return Object.hasOwn(GAME_LABEL_BY_ID, value);
}

export function getGameLabel(game: string): string {
  if (isSupportedGameId(game)) {
    return GAME_LABEL_BY_ID[game];
  }
  const trimmed = game.trim();
  return trimmed.length > 0 ? trimmed : 'Chưa rõ game';
}
