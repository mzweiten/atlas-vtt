export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type RestType = 'short' | 'long' | 'dawn' | 'none';

export type CasterKind = 'full' | 'half' | 'third' | 'pact' | 'none';

export type ProficiencyLevel = 0 | 1 | 2; // none, proficient, expertise

export interface ClassEntry {
  /** Canonical class id (lowercase slug, e.g. 'fighter', 'wizard', or custom vault class id). */
  id: string;
  name: string;
  subclass?: string;
  level: number;
  hitDie: 6 | 8 | 10 | 12;
  /** Optional override for homebrew/third-caster subclasses like Eldritch Knight or Arcane Trickster. */
  casterKind?: CasterKind;
}

export interface HitDiePool {
  die: 6 | 8 | 10 | 12;
  total: number;
  spent: number;
}

export interface SlotTracker {
  max: number;
  used: number;
}

export interface PactMagicTracker {
  slotLevel: number;
  max: number;
  used: number;
}

export interface SpellEntry {
  id: string;
  name: string;
  level: number; // 0 = cantrip
  school: string;
  castingTime: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  prepared: boolean;
  alwaysPrepared?: boolean;
  attackOrSave?: string;
  damage?: string;
  description: string;
  source: 'SRD 5.1' | 'Vault';
  sourcePath?: string;
}

export interface FeatureEntry {
  id: string;
  name: string;
  kind: 'class' | 'subclass' | 'feat' | 'racial' | 'item' | 'custom';
  source: string;
  level?: number;
  description: string;
  maxUses: number;
  used: number;
  recharge: RestType;
  /** Optional source file path if loaded from vault homebrew notes. */
  sourcePath?: string;
}

export interface WeaponAttack {
  id: string;
  name: string;
  ability: AbilityKey;
  proficient: boolean;
  magicBonus: number;
  damageDice: string;
  damageType: string;
  rangeNormalFt: number;
  rangeLongFt: number;
  isRanged: boolean;
  equipped: boolean;
}

export interface SkillEntry {
  key: string;
  label: string;
  ability: AbilityKey;
}

export interface DeathSaves {
  successes: number;
  failures: number;
}

export interface PcSheetData {
  schemaVersion: 1;
  name: string;
  player?: string;
  species?: string;
  background?: string;
  alignment?: string;
  classes: ClassEntry[];
  abilities: Record<AbilityKey, number>;
  savingThrows: Record<AbilityKey, boolean>;
  skills: Record<string, ProficiencyLevel>;
  armorClass: number;
  initiativeBonus: number;
  speed: string;
  hp: {
    current: number;
    max: number;
    temp: number;
  };
  hitDice: Record<string, HitDiePool>; // keyed by die size string e.g. 'd10'
  deathSaves: DeathSaves;
  spellcastingAbility?: AbilityKey;
  /** Standard spell slots keyed by level '1'..'9'. */
  spellSlots: Record<string, SlotTracker>;
  /** Warlock Pact Magic slots (separate pool, resets on short rest). */
  pactSlots: PactMagicTracker;
  spells: SpellEntry[];
  features: FeatureEntry[];
  weapons?: WeaponAttack[];
  levelingMode?: 'milestone' | 'xp';
  xp?: number;
  notes?: string;
}

export interface SrdClassFeatureDef {
  level: number;
  name: string;
  description: string;
  recharge: RestType;
  /** Computes max uses given class level, ability scores, and proficiency bonus. */
  maxUses?: (ctx: {
    classLevel: number;
    totalLevel: number;
    prof: number;
    mods: Record<AbilityKey, number>;
  }) => number;
}

export interface SrdClassDef {
  id: string;
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  primaryAbility: AbilityKey[];
  savingThrows: AbilityKey[];
  casterKind: CasterKind;
  spellcastingAbility?: AbilityKey;
  subclassLevel: number;
  subclassLabel: string;
  srdSubclass: string;
  features: SrdClassFeatureDef[];
}

export interface PluginSettings {
  pcFolder: string;
  homebrewSpellsFolder: string;
  homebrewFeatsFolder: string;
  homebrewFeaturesFolder: string;
  homebrewClassesFolder: string;
  useAtlasDiceWhenAvailable: boolean;
  autoAddClassFeaturesOnLevelChange: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  pcFolder: 'PCs',
  homebrewSpellsFolder: '5e/Spells',
  homebrewFeatsFolder: '5e/Feats',
  homebrewFeaturesFolder: '5e/Features',
  homebrewClassesFolder: '5e/Classes',
  useAtlasDiceWhenAvailable: true,
  autoAddClassFeaturesOnLevelChange: true,
};

export const ABILITY_KEYS: readonly AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const ABILITY_LABELS: Record<AbilityKey, string> = {
  str: 'STR',
  dex: 'DEX',
  con: 'CON',
  int: 'INT',
  wis: 'WIS',
  cha: 'CHA',
};

export const SKILLS_5E_2014: readonly SkillEntry[] = [
  { key: 'acrobatics', label: 'Acrobatics', ability: 'dex' },
  { key: 'animal_handling', label: 'Animal Handling', ability: 'wis' },
  { key: 'arcana', label: 'Arcana', ability: 'int' },
  { key: 'athletics', label: 'Athletics', ability: 'str' },
  { key: 'deception', label: 'Deception', ability: 'cha' },
  { key: 'history', label: 'History', ability: 'int' },
  { key: 'insight', label: 'Insight', ability: 'wis' },
  { key: 'intimidation', label: 'Intimidation', ability: 'cha' },
  { key: 'investigation', label: 'Investigation', ability: 'int' },
  { key: 'medicine', label: 'Medicine', ability: 'wis' },
  { key: 'nature', label: 'Nature', ability: 'int' },
  { key: 'perception', label: 'Perception', ability: 'wis' },
  { key: 'performance', label: 'Performance', ability: 'cha' },
  { key: 'persuasion', label: 'Persuasion', ability: 'cha' },
  { key: 'religion', label: 'Religion', ability: 'int' },
  { key: 'sleight_of_hand', label: 'Sleight of Hand', ability: 'dex' },
  { key: 'stealth', label: 'Stealth', ability: 'dex' },
  { key: 'survival', label: 'Survival', ability: 'wis' },
];
