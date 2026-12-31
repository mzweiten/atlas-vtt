import {
  ABILITY_KEYS,
  type AbilityKey,
  type ClassEntry,
  type PcSheetData,
  type ProficiencyLevel,
  type SkillEntry,
} from '../types';

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatSigned(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function totalCharacterLevel(classes: readonly ClassEntry[]): number {
  const sum = classes.reduce((acc, cls) => acc + Math.max(0, Math.floor(cls.level)), 0);
  return Math.max(1, sum);
}

export function proficiencyBonus(totalLevel: number): number {
  const clamped = Math.max(1, Math.min(20, Math.floor(totalLevel)));
  return Math.floor((clamped - 1) / 4) + 2;
}

export function abilityModifiers(abilities: Record<AbilityKey, number>): Record<AbilityKey, number> {
  return {
    str: abilityModifier(abilities.str),
    dex: abilityModifier(abilities.dex),
    con: abilityModifier(abilities.con),
    int: abilityModifier(abilities.int),
    wis: abilityModifier(abilities.wis),
    cha: abilityModifier(abilities.cha),
  };
}

export function savingThrowBonus(sheet: PcSheetData, key: AbilityKey): number {
  const prof = proficiencyBonus(totalCharacterLevel(sheet.classes));
  const mod = abilityModifier(sheet.abilities[key]);
  return mod + (sheet.savingThrows[key] ? prof : 0);
}

export function skillBonus(sheet: PcSheetData, skill: SkillEntry): number {
  const prof = proficiencyBonus(totalCharacterLevel(sheet.classes));
  const mod = abilityModifier(sheet.abilities[skill.ability]);
  const level: ProficiencyLevel = sheet.skills[skill.key] ?? 0;
  return mod + prof * level;
}

export function passivePerception(sheet: PcSheetData): number {
  return 10 + skillBonus(sheet, { key: 'perception', label: 'Perception', ability: 'wis' });
}

export function formatClassSummary(classes: readonly ClassEntry[]): string {
  if (classes.length === 0) return 'Unclassed 1';
  return classes
    .map((cls) => {
      const sub = cls.subclass?.trim() ? ` (${cls.subclass.trim()})` : '';
      return `${cls.name}${sub} ${cls.level}`;
    })
    .join(' / ');
}

export function createEmptyPcSheet(name = 'New Character'): PcSheetData {
  const abilities: Record<AbilityKey, number> = {
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
  };
  const savingThrows: Record<AbilityKey, boolean> = {
    str: false,
    dex: false,
    con: false,
    int: false,
    wis: false,
    cha: false,
  };
  for (const key of ABILITY_KEYS) {
    savingThrows[key] = key === 'str' || key === 'con';
  }
  return {
    schemaVersion: 1,
    name,
    player: '',
    species: '',
    background: '',
    alignment: '',
    classes: [{ id: 'fighter', name: 'Fighter', subclass: '', level: 1, hitDie: 10 }],
    abilities,
    savingThrows,
    skills: {},
    armorClass: 10,
    initiativeBonus: 0,
    speed: '30 ft',
    hp: { current: 10, max: 10, temp: 0 },
    hitDice: { d10: { die: 10, total: 1, spent: 0 } },
    deathSaves: { successes: 0, failures: 0 },
    spellcastingAbility: undefined,
    spellSlots: {},
    pactSlots: { slotLevel: 0, max: 0, used: 0 },
    spells: [],
    features: [],
    notes: '',
  };
}
