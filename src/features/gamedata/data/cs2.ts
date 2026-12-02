import type { GameCatalog, GameCharacter, GameItem, GameMap } from '../types.ts';

export const CS2_CHARACTERS: readonly GameCharacter[] = [
  // Counter-Terrorist — CT (6)
  { id: 'cs2-sas', name: 'SAS', role: 'CT', side: 'CT', note: 'Special Air Service' },
  { id: 'cs2-fbi', name: 'FBI', role: 'CT', side: 'CT', note: 'FBI SWAT / HRT / Sniper' },
  { id: 'cs2-swat', name: 'SWAT', role: 'CT', side: 'CT' },
  { id: 'cs2-gign', name: 'GIGN', role: 'CT', side: 'CT', note: 'Gendarmerie Nationale' },
  { id: 'cs2-gsg9', name: 'GSG-9', role: 'CT', side: 'CT', note: 'KSK' },
  { id: 'cs2-nswc-seal', name: 'NSWC SEAL', role: 'CT', side: 'CT', note: 'SEAL Team 6' },

  // Terrorist — T (5)
  { id: 'cs2-phoenix-connexion', name: 'Phoenix Connexion', role: 'T', side: 'T' },
  { id: 'cs2-leet-crew', name: 'Leet Crew', role: 'T', side: 'T', note: 'Elite Crew' },
  { id: 'cs2-guerrilla-warfare', name: 'Guerrilla Warfare', role: 'T', side: 'T' },
  { id: 'cs2-the-professionals', name: 'The Professionals', role: 'T', side: 'T' },
  { id: 'cs2-sabre', name: 'Sabre', role: 'T', side: 'T' },
];

export const CS2_ITEMS: readonly GameItem[] = [
  // Pistols (10)
  { id: 'cs2-item-glock-18', name: 'Glock-18', category: 'Pistol', side: 'T' },
  { id: 'cs2-item-usp-s', name: 'USP-S', category: 'Pistol', side: 'CT' },
  { id: 'cs2-item-p2000', name: 'P2000', category: 'Pistol', side: 'CT' },
  { id: 'cs2-item-dual-berettas', name: 'Dual Berettas', category: 'Pistol', side: 'CT/T' },
  { id: 'cs2-item-p250', name: 'P250', category: 'Pistol', side: 'CT/T' },
  { id: 'cs2-item-five-seven', name: 'Five-SeveN', category: 'Pistol', side: 'CT' },
  { id: 'cs2-item-tec-9', name: 'Tec-9', category: 'Pistol', side: 'T' },
  { id: 'cs2-item-cz75-auto', name: 'CZ75-Auto', category: 'Pistol', side: 'CT/T' },
  { id: 'cs2-item-desert-eagle', name: 'Desert Eagle', category: 'Pistol', side: 'CT/T' },
  { id: 'cs2-item-r8-revolver', name: 'R8 Revolver', category: 'Pistol', side: 'CT/T' },

  // SMGs (7)
  { id: 'cs2-item-mac-10', name: 'MAC-10', category: 'SMG', side: 'T' },
  { id: 'cs2-item-mp9', name: 'MP9', category: 'SMG', side: 'CT' },
  { id: 'cs2-item-mp7', name: 'MP7', category: 'SMG', side: 'CT/T' },
  { id: 'cs2-item-mp5-sd', name: 'MP5-SD', category: 'SMG', side: 'CT/T' },
  { id: 'cs2-item-ump-45', name: 'UMP-45', category: 'SMG', side: 'CT/T' },
  { id: 'cs2-item-p90', name: 'P90', category: 'SMG', side: 'CT/T' },
  { id: 'cs2-item-pp-bizon', name: 'PP-Bizon', category: 'SMG', side: 'CT/T' },

  // Rifles — Assault (7)
  { id: 'cs2-item-galil-ar', name: 'Galil AR', category: 'Rifle', side: 'T' },
  { id: 'cs2-item-famas', name: 'FAMAS', category: 'Rifle', side: 'CT' },
  { id: 'cs2-item-ak-47', name: 'AK-47', category: 'Rifle', side: 'T' },
  { id: 'cs2-item-m4a4', name: 'M4A4', category: 'Rifle', side: 'CT' },
  { id: 'cs2-item-m4a1-s', name: 'M4A1-S', category: 'Rifle', side: 'CT' },
  { id: 'cs2-item-aug', name: 'AUG', category: 'Rifle', side: 'CT' },
  { id: 'cs2-item-sg-553', name: 'SG 553', category: 'Rifle', side: 'T' },

  // Rifles — Sniper (4)
  { id: 'cs2-item-ssg-08', name: 'SSG 08', category: 'Sniper', side: 'CT/T' },
  { id: 'cs2-item-awp', name: 'AWP', category: 'Sniper', side: 'CT/T' },
  { id: 'cs2-item-scar-20', name: 'SCAR-20', category: 'Sniper', side: 'CT' },
  { id: 'cs2-item-g3sg1', name: 'G3SG1', category: 'Sniper', side: 'T' },

  // Heavy — Shotguns (4)
  { id: 'cs2-item-nova', name: 'Nova', category: 'Shotgun', side: 'CT/T' },
  { id: 'cs2-item-xm1014', name: 'XM1014', category: 'Shotgun', side: 'CT/T' },
  { id: 'cs2-item-sawed-off', name: 'Sawed-Off', category: 'Shotgun', side: 'T' },
  { id: 'cs2-item-mag-7', name: 'MAG-7', category: 'Shotgun', side: 'CT' },

  // Heavy — Machine Guns (2)
  { id: 'cs2-item-m249', name: 'M249', category: 'LMG', side: 'CT/T' },
  { id: 'cs2-item-negev', name: 'Negev', category: 'LMG', side: 'CT/T' },

  // Grenades / Utility (6)
  { id: 'cs2-item-he-grenade', name: 'HE Grenade', category: 'Grenade', side: 'CT/T' },
  { id: 'cs2-item-flashbang', name: 'Flashbang', category: 'Grenade', side: 'CT/T' },
  { id: 'cs2-item-smoke-grenade', name: 'Smoke Grenade', category: 'Grenade', side: 'CT/T' },
  { id: 'cs2-item-molotov', name: 'Molotov', category: 'Grenade', side: 'T' },
  { id: 'cs2-item-incendiary-grenade', name: 'Incendiary Grenade', category: 'Grenade', side: 'CT' },
  { id: 'cs2-item-decoy-grenade', name: 'Decoy Grenade', category: 'Grenade', side: 'CT/T' },

  // Gear & Equipment (5)
  { id: 'cs2-item-kevlar-vest', name: 'Kevlar Vest', category: 'Gear', side: 'CT/T' },
  { id: 'cs2-item-kevlar-helmet', name: 'Kevlar + Helmet', category: 'Gear', side: 'CT/T' },
  { id: 'cs2-item-zeus-x27', name: 'Zeus x27', category: 'Gear', side: 'CT/T' },
  { id: 'cs2-item-defuse-kit', name: 'Defuse Kit', category: 'Gear', side: 'CT' },
  { id: 'cs2-item-c4-explosive', name: 'C4 Explosive', category: 'Gear', side: 'T' },
];

export const CS2_MAPS: readonly GameMap[] = [
  // Active Duty / Premier (7)
  { id: 'cs2-map-ancient', name: 'Ancient', pool: 'Active Duty' },
  { id: 'cs2-map-anubis', name: 'Anubis', pool: 'Active Duty' },
  { id: 'cs2-map-cache', name: 'Cache', pool: 'Active Duty' },
  { id: 'cs2-map-dust-ii', name: 'Dust II', pool: 'Active Duty' },
  { id: 'cs2-map-inferno', name: 'Inferno', pool: 'Active Duty' },
  { id: 'cs2-map-mirage', name: 'Mirage', pool: 'Active Duty' },
  { id: 'cs2-map-nuke', name: 'Nuke', pool: 'Active Duty' },

  // Reserve / Competitive (5)
  { id: 'cs2-map-train', name: 'Train', pool: 'Reserve' },
  { id: 'cs2-map-vertigo', name: 'Vertigo', pool: 'Reserve' },
  { id: 'cs2-map-overpass', name: 'Overpass', pool: 'Reserve' },
  { id: 'cs2-map-office', name: 'Office', pool: 'Reserve', note: 'Hostage' },
  { id: 'cs2-map-italy', name: 'Italy', pool: 'Reserve', note: 'Hostage' },
];

export const CS2_CATALOG: GameCatalog = {
  gameId: 'cs2',
  gameName: 'CS2',
  characterTerm: 'Phe / Đơn vị',
  itemTerm: 'Vũ khí & Trang bị',
  characters: CS2_CHARACTERS,
  items: CS2_ITEMS,
  maps: CS2_MAPS,
};
