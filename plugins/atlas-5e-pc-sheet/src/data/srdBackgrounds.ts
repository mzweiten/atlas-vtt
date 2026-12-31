export interface BackgroundDef {
  id: string;
  name: string;
  skills: string[]; // skill keys matching SKILLS_5E_2014
  tools: string[];
  languages: number;
  featureName: string;
  featureDesc: string;
  startingGoldGp: number;
  equipment: string[];
  source: 'SRD 5.1' | 'Custom';
}

export const SRD_2014_BACKGROUNDS: readonly BackgroundDef[] = [
  {
    id: 'acolyte',
    name: 'Acolyte',
    skills: ['insight', 'religion'],
    tools: [],
    languages: 2,
    featureName: 'Shelter of the Faithful',
    featureDesc: 'Free healing and care at temples of your faith for you and your companions.',
    startingGoldGp: 15,
    equipment: ['Holy symbol', 'Prayer book', '5 sticks of incense', 'Vestments', 'Common clothes'],
    source: 'SRD 5.1',
  },
  {
    id: 'custom',
    name: 'Custom Background',
    skills: [],
    tools: [],
    languages: 1,
    featureName: 'Custom Background Feature',
    featureDesc: 'Choose any two skill proficiencies and two tools or languages.',
    startingGoldGp: 15,
    equipment: ['Common clothes', 'Belt pouch'],
    source: 'Custom',
  },
];

export interface StartingWeaponTemplate {
  id: string;
  name: string;
  ability: 'str' | 'dex';
  damageDice: string;
  damageType: string;
  rangeNormalFt: number;
  rangeLongFt: number;
  isRanged: boolean;
}

export const DEFAULT_CLASS_STARTING_WEAPONS: Record<string, StartingWeaponTemplate[]> = {
  barbarian: [{ id: 'greataxe', name: 'Greataxe', ability: 'str', damageDice: '1d12', damageType: 'slashing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  bard: [{ id: 'rapier', name: 'Rapier', ability: 'dex', damageDice: '1d8', damageType: 'piercing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  cleric: [{ id: 'mace', name: 'Mace', ability: 'str', damageDice: '1d6', damageType: 'bludgeoning', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  druid: [{ id: 'scimitar', name: 'Scimitar', ability: 'dex', damageDice: '1d6', damageType: 'slashing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  fighter: [
    { id: 'longsword', name: 'Longsword', ability: 'str', damageDice: '1d8', damageType: 'slashing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false },
    { id: 'light-crossbow', name: 'Light Crossbow', ability: 'dex', damageDice: '1d8', damageType: 'piercing', rangeNormalFt: 80, rangeLongFt: 320, isRanged: true },
  ],
  monk: [{ id: 'shortsword', name: 'Shortsword', ability: 'dex', damageDice: '1d6', damageType: 'piercing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  paladin: [{ id: 'longsword', name: 'Longsword', ability: 'str', damageDice: '1d8', damageType: 'slashing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
  ranger: [{ id: 'longbow', name: 'Longbow', ability: 'dex', damageDice: '1d8', damageType: 'piercing', rangeNormalFt: 150, rangeLongFt: 600, isRanged: true }],
  rogue: [
    { id: 'rapier', name: 'Rapier', ability: 'dex', damageDice: '1d8', damageType: 'piercing', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false },
    { id: 'shortbow', name: 'Shortbow', ability: 'dex', damageDice: '1d6', damageType: 'piercing', rangeNormalFt: 80, rangeLongFt: 320, isRanged: true },
  ],
  sorcerer: [{ id: 'dagger', name: 'Dagger', ability: 'dex', damageDice: '1d4', damageType: 'piercing', rangeNormalFt: 20, rangeLongFt: 60, isRanged: true }],
  warlock: [{ id: 'light-crossbow', name: 'Light Crossbow', ability: 'dex', damageDice: '1d8', damageType: 'piercing', rangeNormalFt: 80, rangeLongFt: 320, isRanged: true }],
  wizard: [{ id: 'quarterstaff', name: 'Quarterstaff', ability: 'str', damageDice: '1d6', damageType: 'bludgeoning', rangeNormalFt: 5, rangeLongFt: 5, isRanged: false }],
};

export const CLASS_STARTING_GOLD_DICE: Record<string, string> = {
  barbarian: '2d4×10 gp',
  bard: '5d4×10 gp',
  cleric: '5d4×10 gp',
  druid: '2d4×10 gp',
  fighter: '5d4×10 gp',
  monk: '5d4 gp',
  paladin: '5d4×10 gp',
  ranger: '5d4×10 gp',
  rogue: '4d4×10 gp',
  sorcerer: '3d4×10 gp',
  warlock: '4d4×10 gp',
  wizard: '4d4×10 gp',
};
