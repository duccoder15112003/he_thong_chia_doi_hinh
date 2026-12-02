import type { SupportedGameId } from '../../room/types.ts';
import type { GameCatalog } from '../types.ts';
import { CS2_CATALOG } from './cs2.ts';
import { LIEN_QUAN_CATALOG } from './lienQuan.ts';
import { LMHT_CATALOG } from './lmht.ts';
import { VALORANT_CATALOG } from './valorant.ts';

export const GAME_CATALOGS: Readonly<Record<SupportedGameId, GameCatalog>> = {
  'lien-quan': LIEN_QUAN_CATALOG,
  lmht: LMHT_CATALOG,
  valorant: VALORANT_CATALOG,
  cs2: CS2_CATALOG,
};

export function getGameCatalog(gameId: SupportedGameId): GameCatalog {
  return GAME_CATALOGS[gameId];
}
