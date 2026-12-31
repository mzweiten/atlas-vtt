import { getSrdClass } from '../data/srdClasses';
import type { AbilityKey, CasterKind, ClassEntry, PactMagicTracker, PcSheetData, SlotTracker } from '../types';
import { abilityModifier, proficiencyBonus, totalCharacterLevel } from './abilities';

/**
 * Standard 5e (2014) spell slot progression table (PHB p. 165).
 * Index 0 is caster level 1; each entry holds slots for levels 1 through 9.
 */
const MULTICLASS_SLOT_TABLE: readonly (readonly number[])[] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** Warlock Pact Magic progression: [slotCount, slotLevel] for levels 1..20. */
const PACT_MAGIC_TABLE: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 1],
  [2, 2],
  [2, 2],
  [2, 3],
  [2, 3],
  [2, 4],
  [2, 4],
  [2, 5],
  [2, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [4, 5],
  [4, 5],
  [4, 5],
  [4, 5],
];

export function resolveCasterKind(cls: ClassEntry): CasterKind {
  if (cls.casterKind) return cls.casterKind;
  const sub = cls.subclass?.toLowerCase() ?? '';
  if (sub.includes('eldritch knight') || sub.includes('arcane trickster')) {
    return 'third';
  }
  return getSrdClass(cls.id)?.casterKind ?? 'none';
}

/**
 * Computes effective multiclass spellcaster level using exact 5e (2014) rules.
 * Single-class half-casters round up starting at level 2 (e.g. Paladin 3 => 2),
 * while multiclass half-casters round down (floor(level / 2)).
 */
export function effectiveSpellcasterLevel(classes: readonly ClassEntry[]): number {
  const nonPactCasters = classes.filter((cls) => {
    const kind = resolveCasterKind(cls);
    return kind === 'full' || kind === 'half' || kind === 'third';
  });

  if (nonPactCasters.length === 0) return 0;

  if (nonPactCasters.length === 1) {
    const cls = nonPactCasters[0];
    const kind = resolveCasterKind(cls);
    if (kind === 'full') return Math.min(20, cls.level);
    if (kind === 'half') return cls.level >= 2 ? Math.ceil(cls.level / 2) : 0;
    if (kind === 'third') return cls.level >= 3 ? Math.ceil(cls.level / 3) : 0;
    return 0;
  }

  let total = 0;
  for (const cls of nonPactCasters) {
    const kind = resolveCasterKind(cls);
    if (kind === 'full') total += cls.level;
    else if (kind === 'half') total += Math.floor(cls.level / 2);
    else if (kind === 'third') total += Math.floor(cls.level / 3);
  }
  return Math.min(20, total);
}

export function computeMaxSpellSlots(classes: readonly ClassEntry[]): Record<string, number> {
  const casterLevel = effectiveSpellcasterLevel(classes);
  const result: Record<string, number> = {};
  if (casterLevel <= 0) return result;
  const row = MULTICLASS_SLOT_TABLE[Math.min(20, casterLevel) - 1];
  row.forEach((max, index) => {
    result[String(index + 1)] = max;
  });
  return result;
}

export function computeMaxPactMagic(classes: readonly ClassEntry[]): { max: number; slotLevel: number } {
  const warlockLevel = classes
    .filter((cls) => resolveCasterKind(cls) === 'pact')
    .reduce((acc, cls) => acc + Math.max(0, Math.floor(cls.level)), 0);
  if (warlockLevel <= 0) return { max: 0, slotLevel: 0 };
  const [max, slotLevel] = PACT_MAGIC_TABLE[Math.min(20, warlockLevel) - 1];
  return { max, slotLevel };
}

/** Recalculates standard spell slots & Pact Magic slots while preserving spent counts. */
export function syncSpellSlots(sheet: PcSheetData): PcSheetData {
  const maxByLevel = computeMaxSpellSlots(sheet.classes);
  const nextSlots: Record<string, SlotTracker> = {};
  for (const [lvl, max] of Object.entries(maxByLevel)) {
    const prevUsed = sheet.spellSlots[lvl]?.used ?? 0;
    nextSlots[lvl] = { max, used: Math.min(prevUsed, max) };
  }

  const pact = computeMaxPactMagic(sheet.classes);
  const nextPact: PactMagicTracker = {
    slotLevel: pact.slotLevel,
    max: pact.max,
    used: pact.max > 0 ? Math.min(sheet.pactSlots.used ?? 0, pact.max) : 0,
  };

  return {
    ...sheet,
    spellSlots: nextSlots,
    pactSlots: nextPact,
  };
}

export function resolveSpellcastingAbility(sheet: PcSheetData): AbilityKey | undefined {
  if (sheet.spellcastingAbility) return sheet.spellcastingAbility;
  for (const cls of sheet.classes) {
    const def = getSrdClass(cls.id);
    if (def?.spellcastingAbility) return def.spellcastingAbility;
  }
  return undefined;
}

export function spellAttackBonus(sheet: PcSheetData): number | null {
  const ability = resolveSpellcastingAbility(sheet);
  if (!ability) return null;
  return proficiencyBonus(totalCharacterLevel(sheet.classes)) + abilityModifier(sheet.abilities[ability]);
}

export function spellSaveDc(sheet: PcSheetData): number | null {
  const attack = spellAttackBonus(sheet);
  if (attack === null) return null;
  return 8 + attack;
}
