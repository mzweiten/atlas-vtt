import { DEFAULT_CLASS_STARTING_WEAPONS, SRD_2014_BACKGROUNDS } from '../data/srdBackgrounds';
import { getSrdClass } from '../data/srdClasses';
import { SRD_2014_RACES } from '../data/srdRaces';
import { getSubclassesForClass } from '../data/srdSubclasses';
import { ABILITY_KEYS, type AbilityKey, type FeatureEntry, type PcSheetData } from '../types';
import { abilityModifier, createEmptyPcSheet } from './abilities';
import { syncClassFeatures } from './classFeatures';
import { syncHitDice } from './hpAndRest';
import { syncSpellSlots } from './spellcasting';

export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];
export const POINT_BUY_BUDGET = 27;

/** 5e (2014) PHB p. 13 Point Buy cost table for ability scores 8..15. */
const POINT_BUY_COST: Readonly<Record<number, number>> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export interface RolledAbilityResult {
  dice: [number, number, number, number];
  dropped: number;
  total: number;
}

export function roll4d6DropLowest(rng: () => number = Math.random): RolledAbilityResult {
  const dice: [number, number, number, number] = [
    Math.floor(rng() * 6) + 1,
    Math.floor(rng() * 6) + 1,
    Math.floor(rng() * 6) + 1,
    Math.floor(rng() * 6) + 1,
  ];
  const sorted = [...dice].sort((a, b) => a - b);
  const dropped = sorted[0];
  const total = sorted[1] + sorted[2] + sorted[3];
  return { dice, dropped, total };
}

export function pointBuyCost(score: number): number {
  return POINT_BUY_COST[score] ?? 0;
}

export function totalPointBuySpent(abilities: Record<AbilityKey, number>): number {
  return ABILITY_KEYS.reduce((sum, key) => sum + pointBuyCost(abilities[key]), 0);
}

export interface CharacterCreationDraft {
  name: string;
  player: string;
  alignment: string;
  levelingMode: 'milestone' | 'xp';
  raceId: string;
  useFlexibleAsi: boolean;
  flexPlusTwo: AbilityKey;
  flexPlusOne: AbilityKey;
  classId: string;
  subclassName: string;
  baseAbilities: Record<AbilityKey, number>;
  backgroundId: string;
  customBgName?: string;
  selectedSkills: string[];
  bonusFeat?: FeatureEntry;
  equipmentMode: 'pack' | 'gold';
  startingGoldNote?: string;
  languages: string[];
}

export function computeFinalAbilities(draft: CharacterCreationDraft): Record<AbilityKey, number> {
  const out: Record<AbilityKey, number> = { ...draft.baseAbilities };
  const race = SRD_2014_RACES.find((r) => r.id === draft.raceId);

  if (draft.useFlexibleAsi || draft.raceId === 'custom-lineage') {
    out[draft.flexPlusTwo] = Math.min(20, out[draft.flexPlusTwo] + 2);
    if (draft.raceId !== 'custom-lineage' && draft.flexPlusOne !== draft.flexPlusTwo) {
      out[draft.flexPlusOne] = Math.min(20, out[draft.flexPlusOne] + 1);
    }
    return out;
  }

  if (draft.raceId === 'human-variant') {
    out[draft.flexPlusTwo] = Math.min(20, out[draft.flexPlusTwo] + 1);
    if (draft.flexPlusOne !== draft.flexPlusTwo) {
      out[draft.flexPlusOne] = Math.min(20, out[draft.flexPlusOne] + 1);
    }
    return out;
  }

  for (const key of ABILITY_KEYS) {
    const bonus = race?.bonuses[key] ?? 0;
    if (bonus) out[key] = Math.min(20, out[key] + bonus);
  }
  return out;
}

export function buildStartingPcSheet(draft: CharacterCreationDraft): PcSheetData {
  const cls = getSrdClass(draft.classId) ?? getSrdClass('fighter')!;
  const race = SRD_2014_RACES.find((r) => r.id === draft.raceId) ?? SRD_2014_RACES[0];
  const bg = SRD_2014_BACKGROUNDS.find((b) => b.id === draft.backgroundId) ?? SRD_2014_BACKGROUNDS[0];
  const abilities = computeFinalAbilities(draft);
  const conMod = abilityModifier(abilities.con);
  const dexMod = abilityModifier(abilities.dex);

  const base = createEmptyPcSheet(draft.name.trim() || 'New Hero');
  const savingThrows: Record<AbilityKey, boolean> = {
    str: false,
    dex: false,
    con: false,
    int: false,
    wis: false,
    cha: false,
  };
  for (const st of cls.savingThrows) savingThrows[st] = true;

  const skills: PcSheetData['skills'] = {};
  for (const sk of [...bg.skills, ...draft.selectedSkills]) {
    skills[sk] = 1;
  }

  // Level 1 HP is maximum hit die + CON modifier (+1 for Hill Dwarf Toughness).
  const hillDwarfBonus = race.id === 'dwarf-hill' ? 1 : 0;
  const maxHp = Math.max(1, cls.hitDie + conMod + hillDwarfBonus);

  const features: FeatureEntry[] = [];
  for (const trait of race.traits) {
    features.push({
      id: `racial:${race.id}:${trait.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: trait,
      kind: 'racial',
      source: race.name,
      description: trait,
      maxUses: 0,
      used: 0,
      recharge: 'none',
    });
  }
  if (draft.bonusFeat) {
    features.push({ ...draft.bonusFeat, used: 0 });
  }
  if (bg.featureName) {
    features.push({
      id: `bg:${bg.id}`,
      name: bg.featureName,
      kind: 'custom',
      source: bg.name === 'Custom Background' && draft.customBgName ? draft.customBgName : bg.name,
      description: bg.featureDesc,
      maxUses: 0,
      used: 0,
      recharge: 'none',
    });
  }

  // Level 1 subclass feature sync (Cleric, Sorcerer, Warlock).
  if (draft.subclassName) {
    const subDef = getSubclassesForClass(cls.id).find(
      (s) => s.name.toLowerCase() === draft.subclassName.toLowerCase()
    );
    if (subDef) {
      for (const sf of subDef.features.filter((f) => f.level === 1)) {
        features.push({
          id: `subclass:${subDef.id}:${sf.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: sf.name,
          kind: 'subclass',
          source: subDef.name,
          level: 1,
          description: sf.description,
          maxUses: sf.maxUses ?? 0,
          used: 0,
          recharge: sf.recharge,
        });
      }
    }
  }

  const starterWeapons = draft.equipmentMode === 'pack'
    ? (DEFAULT_CLASS_STARTING_WEAPONS[cls.id] ?? []).map((w) => ({
        ...w,
        proficient: true,
        magicBonus: 0,
        equipped: true,
      }))
    : [];

  let sheet: PcSheetData = {
    ...base,
    name: draft.name.trim() || 'New Hero',
    player: draft.player.trim(),
    species: race.name,
    background: bg.name === 'Custom Background' && draft.customBgName ? draft.customBgName : bg.name,
    alignment: draft.alignment.trim(),
    levelingMode: draft.levelingMode,
    xp: 0,
    classes: [
      {
        id: cls.id,
        name: cls.name,
        subclass: draft.subclassName.trim(),
        level: 1,
        hitDie: cls.hitDie,
      },
    ],
    abilities,
    savingThrows,
    skills,
    armorClass: Math.max(10, 10 + dexMod),
    initiativeBonus: 0,
    speed: race.speed,
    hp: { current: maxHp, max: maxHp, temp: 0 },
    spellcastingAbility: cls.spellcastingAbility,
    features,
    weapons: starterWeapons,
    notes: [
      draft.languages.length > 0 ? `Languages: ${draft.languages.join(', ')}` : '',
      draft.equipmentMode === 'pack'
        ? `Starting Equipment: ${bg.equipment.join(', ')}`
        : `Starting Gold: ${draft.startingGoldNote || `${bg.startingGoldGp} gp`}`,
    ]
      .filter(Boolean)
      .join('\n'),
  };

  sheet = syncClassFeatures(syncSpellSlots(syncHitDice(sheet)));
  return sheet;
}
