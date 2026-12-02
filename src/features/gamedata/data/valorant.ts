import type { GameCatalog, GameCharacter, GameItem } from '../types.ts';

export const VALORANT_CHARACTERS: readonly GameCharacter[] = [
  // Duelist (9)
  { id: 'val-hush', name: 'Hush', role: 'Duelist' },
  { id: 'val-iso', name: 'Iso', role: 'Duelist' },
  { id: 'val-jett', name: 'Jett', role: 'Duelist' },
  { id: 'val-neon', name: 'Neon', role: 'Duelist' },
  { id: 'val-phoenix', name: 'Phoenix', role: 'Duelist' },
  { id: 'val-raze', name: 'Raze', role: 'Duelist' },
  { id: 'val-reyna', name: 'Reyna', role: 'Duelist' },
  { id: 'val-waylay', name: 'Waylay', role: 'Duelist' },
  { id: 'val-yoru', name: 'Yoru', role: 'Duelist' },

  // Controller (7)
  { id: 'val-astra', name: 'Astra', role: 'Controller' },
  { id: 'val-brimstone', name: 'Brimstone', role: 'Controller' },
  { id: 'val-clove', name: 'Clove', role: 'Controller' },
  { id: 'val-harbor', name: 'Harbor', role: 'Controller' },
  { id: 'val-miks', name: 'Miks', role: 'Controller' },
  { id: 'val-omen', name: 'Omen', role: 'Controller' },
  { id: 'val-viper', name: 'Viper', role: 'Controller' },

  // Initiator (7)
  { id: 'val-breach', name: 'Breach', role: 'Initiator' },
  { id: 'val-fade', name: 'Fade', role: 'Initiator' },
  { id: 'val-gekko', name: 'Gekko', role: 'Initiator' },
  { id: 'val-kayo', name: 'KAY/O', role: 'Initiator' },
  { id: 'val-skye', name: 'Skye', role: 'Initiator' },
  { id: 'val-sova', name: 'Sova', role: 'Initiator' },
  { id: 'val-tejo', name: 'Tejo', role: 'Initiator' },

  // Sentinel (7)
  { id: 'val-chamber', name: 'Chamber', role: 'Sentinel' },
  { id: 'val-cypher', name: 'Cypher', role: 'Sentinel' },
  { id: 'val-deadlock', name: 'Deadlock', role: 'Sentinel' },
  { id: 'val-killjoy', name: 'Killjoy', role: 'Sentinel' },
  { id: 'val-sage', name: 'Sage', role: 'Sentinel' },
  { id: 'val-veto', name: 'Veto', role: 'Sentinel' },
  { id: 'val-vyse', name: 'Vyse', role: 'Sentinel' },
];

export const VALORANT_ITEMS: readonly GameItem[] = [
  // Sidearm (6)
  { id: 'val-item-classic', name: 'Classic', category: 'Sidearm', cost: 0 },
  { id: 'val-item-shorty', name: 'Shorty', category: 'Sidearm', cost: 300 },
  { id: 'val-item-frenzy', name: 'Frenzy', category: 'Sidearm', cost: 450 },
  { id: 'val-item-ghost', name: 'Ghost', category: 'Sidearm', cost: 500 },
  { id: 'val-item-bandit', name: 'Bandit', category: 'Sidearm', cost: 600 },
  { id: 'val-item-sheriff', name: 'Sheriff', category: 'Sidearm', cost: 800 },

  // SMG (2)
  { id: 'val-item-stinger', name: 'Stinger', category: 'SMG', cost: 1100 },
  { id: 'val-item-spectre', name: 'Spectre', category: 'SMG', cost: 1600 },

  // Shotgun (2)
  { id: 'val-item-bucky', name: 'Bucky', category: 'Shotgun', cost: 850 },
  { id: 'val-item-judge', name: 'Judge', category: 'Shotgun', cost: 1850 },

  // Rifle (4)
  { id: 'val-item-bulldog', name: 'Bulldog', category: 'Rifle', cost: 2050 },
  { id: 'val-item-guardian', name: 'Guardian', category: 'Rifle', cost: 2250 },
  { id: 'val-item-phantom', name: 'Phantom', category: 'Rifle', cost: 2900 },
  { id: 'val-item-vandal', name: 'Vandal', category: 'Rifle', cost: 2900 },

  // Sniper (3)
  { id: 'val-item-marshal', name: 'Marshal', category: 'Sniper', cost: 950 },
  { id: 'val-item-outlaw', name: 'Outlaw', category: 'Sniper', cost: 2400 },
  { id: 'val-item-operator', name: 'Operator', category: 'Sniper', cost: 4700 },

  // Machine Gun (2)
  { id: 'val-item-ares', name: 'Ares', category: 'Machine Gun', cost: 1600 },
  { id: 'val-item-odin', name: 'Odin', category: 'Machine Gun', cost: 3200 },

  // Melee (1)
  { id: 'val-item-tactical-knife', name: 'Tactical Knife', category: 'Melee', cost: 0 },

  // Shield (3)
  { id: 'val-item-light-armor', name: 'Light Armor', category: 'Shield', cost: 400 },
  { id: 'val-item-regen-shield', name: 'Regen Shield', category: 'Shield', cost: 650 },
  { id: 'val-item-heavy-armor', name: 'Heavy Armor', category: 'Shield', cost: 1000 },
];

export const VALORANT_CATALOG: GameCatalog = {
  gameId: 'valorant',
  gameName: 'Valorant',
  characterTerm: 'Đặc vụ',
  itemTerm: 'Vũ khí & Giáp',
  characters: VALORANT_CHARACTERS,
  items: VALORANT_ITEMS,
};
