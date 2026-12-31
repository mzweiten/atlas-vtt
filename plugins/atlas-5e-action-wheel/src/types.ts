export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type RollMode = 'advantage' | 'normal' | 'disadvantage';

export type RangeBand = 'melee' | 'normal' | 'long' | 'out_of_range';

/** Cross-plugin workspace events shared between PC Sheet, Encounter, and Action Wheel plugins. */
export const SHARED_EVENTS = {
  PC_DATA_UPDATED: 'atlas-5e:data-updated',
  ROLL_REQUESTED: 'atlas-5e:roll-requested',
  COMBATANTS_UPDATED: 'atlas-5e:combatants-updated',
} as const;

export interface TokenActorSnapshot {
  id: string;
  name: string;
  side: 'pc' | 'npc';
  xFt: number;
  yFt: number;
  elevationFt: number;
  ac: number;
  conditions: string[];
  proficiencyBonus: number;
  abilities: Record<AbilityKey, number>;
  savingThrows: Record<AbilityKey, boolean>;
  notePath?: string;
}

export interface WheelActionItem {
  id: string;
  name: string;
  kind: 'weapon' | 'spell' | 'ability';
  isRanged: boolean;
  rangeNormalFt: number;
  rangeLongFt: number;
  /** Optional attack bonus already computed; if omitted, computed from ability + prof + magicBonus. */
  attackBonus?: number;
  ability?: AbilityKey;
  proficient?: boolean;
  magicBonus?: number;
  /** Optional save DC for spell/feature saves instead of attack rolls. */
  saveAbility?: AbilityKey;
  saveDc?: number;
  damageDice?: string;
  damageType?: string;
}

export interface AttackRollEvaluation {
  distanceFt: number;
  rangeBand: RangeBand;
  inRange: boolean;
  rollMode: RollMode;
  advReasons: string[];
  disadvReasons: string[];
  attackBonus: number;
  formula: string;
}

export interface SaveEvaluation {
  saveAbility: AbilityKey;
  saveDc: number;
  saveBonus: number;
  rollMode: RollMode;
  autoFail: boolean;
  reasons: string[];
  formula: string;
}

export interface RollChoiceOption {
  id: string;
  label: string;
  category: 'ability' | 'save' | 'skill' | 'tool';
  ability?: AbilityKey;
}

export interface RollRequest {
  id: string;
  targetTokenIds: string[];
  targetNames: string[];
  options: RollChoiceOption[];
  dc?: number;
  prompt?: string;
  createdAt: number;
  completed: boolean;
}

export const TOOL_ROLL_OPTIONS: readonly RollChoiceOption[] = [
  { id: 'tool:thieves', label: "Thieves' Tools", category: 'tool', ability: 'dex' },
  { id: 'tool:herbalism', label: 'Herbalism Kit', category: 'tool', ability: 'wis' },
  { id: 'tool:alchemist', label: "Alchemist's Supplies", category: 'tool', ability: 'int' },
  { id: 'tool:smith', label: "Smith's Tools", category: 'tool', ability: 'str' },
  { id: 'tool:disguise', label: 'Disguise Kit', category: 'tool', ability: 'cha' },
  { id: 'tool:vehicles', label: 'Vehicles (Land/Water)', category: 'tool', ability: 'dex' },
];

export const ABILITY_SAVE_OPTIONS: readonly RollChoiceOption[] = [
  { id: 'save:str', label: 'STR Save', category: 'save', ability: 'str' },
  { id: 'save:dex', label: 'DEX Save', category: 'save', ability: 'dex' },
  { id: 'save:con', label: 'CON Save', category: 'save', ability: 'con' },
  { id: 'save:int', label: 'INT Save', category: 'save', ability: 'int' },
  { id: 'save:wis', label: 'WIS Save', category: 'save', ability: 'wis' },
  { id: 'save:cha', label: 'CHA Save', category: 'save', ability: 'cha' },
];

export const SKILL_ROLL_OPTIONS: readonly RollChoiceOption[] = [
  { id: 'skill:acrobatics', label: 'Acrobatics (DEX)', category: 'skill', ability: 'dex' },
  { id: 'skill:athletics', label: 'Athletics (STR)', category: 'skill', ability: 'str' },
  { id: 'skill:arcana', label: 'Arcana (INT)', category: 'skill', ability: 'int' },
  { id: 'skill:deception', label: 'Deception (CHA)', category: 'skill', ability: 'cha' },
  { id: 'skill:insight', label: 'Insight (WIS)', category: 'skill', ability: 'wis' },
  { id: 'skill:intimidation', label: 'Intimidation (CHA)', category: 'skill', ability: 'cha' },
  { id: 'skill:investigation', label: 'Investigation (INT)', category: 'skill', ability: 'int' },
  { id: 'skill:perception', label: 'Perception (WIS)', category: 'skill', ability: 'wis' },
  { id: 'skill:persuasion', label: 'Persuasion (CHA)', category: 'skill', ability: 'cha' },
  { id: 'skill:sleight_of_hand', label: 'Sleight of Hand (DEX)', category: 'skill', ability: 'dex' },
  { id: 'skill:stealth', label: 'Stealth (DEX)', category: 'skill', ability: 'dex' },
  { id: 'skill:survival', label: 'Survival (WIS)', category: 'skill', ability: 'wis' },
];
