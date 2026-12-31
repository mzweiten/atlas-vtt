import { getSrdClass } from '../data/srdClasses';
import { getSubclassesForClass } from '../data/srdSubclasses';
import type { PcSheetData } from '../types';
import { abilityModifier, proficiencyBonus, totalCharacterLevel } from './abilities';
import { syncClassFeatures } from './classFeatures';
import { syncHitDice } from './hpAndRest';
import { computeMaxPactMagic, computeMaxSpellSlots, syncSpellSlots } from './spellcasting';

export interface LevelUpChecklistItem {
  id: string;
  label: string;
  category: 'hp' | 'subclass' | 'asi' | 'feature' | 'spells' | 'prof';
  required: boolean;
}

const ASI_LEVELS_STANDARD = new Set([4, 8, 12, 16, 19]);
const ASI_LEVELS_FIGHTER = new Set([4, 6, 8, 12, 14, 16, 19]);
const ASI_LEVELS_ROGUE = new Set([4, 8, 10, 12, 16, 19]);

export function grantsAsiAtClassLevel(classId: string, classLevel: number): boolean {
  const key = classId.toLowerCase();
  if (key === 'fighter') return ASI_LEVELS_FIGHTER.has(classLevel);
  if (key === 'rogue') return ASI_LEVELS_ROGUE.has(classLevel);
  return ASI_LEVELS_STANDARD.has(classLevel);
}

export function buildLevelUpChecklist(
  sheet: PcSheetData,
  targetClassId: string,
  targetClassName: string,
  newClassLevel: number,
  subclassName?: string
): LevelUpChecklistItem[] {
  const items: LevelUpChecklistItem[] = [];
  const def = getSrdClass(targetClassId);
  const oldTotal = totalCharacterLevel(sheet.classes);
  const newTotal = oldTotal + 1;

  items.push({
    id: 'hp',
    label: `Add HP gain (${def ? `d${def.hitDie}` : 'hit die'} + CON ${abilityModifier(sheet.abilities.con) >= 0 ? `+${abilityModifier(sheet.abilities.con)}` : abilityModifier(sheet.abilities.con)}) & +1 Hit Die`,
    category: 'hp',
    required: true,
  });

  if (proficiencyBonus(newTotal) > proficiencyBonus(oldTotal)) {
    items.push({
      id: 'prof',
      label: `Proficiency Bonus increases from +${proficiencyBonus(oldTotal)} to +${proficiencyBonus(newTotal)}`,
      category: 'prof',
      required: true,
    });
  }

  if (def && newClassLevel === def.subclassLevel) {
    items.push({
      id: 'subclass',
      label: `Choose ${def.subclassLabel} (${def.name} subclass)`,
      category: 'subclass',
      required: true,
    });
  }

  if (grantsAsiAtClassLevel(targetClassId, newClassLevel)) {
    items.push({
      id: 'asi',
      label: `Ability Score Improvement (+2 or +1/+1) or choose a Feat`,
      category: 'asi',
      required: true,
    });
  }

  if (def) {
    const newFeatures = def.features.filter((f) => f.level === newClassLevel);
    for (const f of newFeatures) {
      items.push({
        id: `feat:${f.name}`,
        label: `New ${def.name} feature: ${f.name}`,
        category: 'feature',
        required: false,
      });
    }
  }

  if (subclassName) {
    const subDef = getSubclassesForClass(targetClassId).find(
      (s) => s.name.toLowerCase() === subclassName.toLowerCase()
    );
    if (subDef) {
      for (const sf of subDef.features.filter((f) => f.level === newClassLevel)) {
        items.push({
          id: `subfeat:${sf.name}`,
          label: `New ${subDef.name} feature: ${sf.name}`,
          category: 'feature',
          required: false,
        });
      }
    }
  }

  // Check if spell slots or Pact Magic changed.
  const simulatedClasses = sheet.classes.map((c) => ({ ...c }));
  const existing = simulatedClasses.find((c) => c.id === targetClassId);
  if (existing) existing.level = newClassLevel;
  else simulatedClasses.push({ id: targetClassId, name: targetClassName, level: 1, hitDie: def?.hitDie ?? 8 });

  const oldSlots = computeMaxSpellSlots(sheet.classes);
  const newSlots = computeMaxSpellSlots(simulatedClasses);
  if (JSON.stringify(oldSlots) !== JSON.stringify(newSlots)) {
    items.push({
      id: 'slots',
      label: `Update spell slots & choose/prepare newly available spells`,
      category: 'spells',
      required: false,
    });
  }

  const oldPact = computeMaxPactMagic(sheet.classes);
  const newPact = computeMaxPactMagic(simulatedClasses);
  if (oldPact.max !== newPact.max || oldPact.slotLevel !== newPact.slotLevel) {
    items.push({
      id: 'pact',
      label: `Pact Magic updates to ${newPact.max} slot(s) of level ${newPact.slotLevel}`,
      category: 'spells',
      required: false,
    });
  }

  return items;
}

export function applyLevelUp(
  sheet: PcSheetData,
  params: {
    classId: string;
    className: string;
    hitDie: 6 | 8 | 10 | 12;
    hpGain: number;
    subclass?: string;
  }
): PcSheetData {
  const nextClasses = sheet.classes.map((c) => ({ ...c }));
  const existingIdx = nextClasses.findIndex((c) => c.id === params.classId);

  if (existingIdx >= 0) {
    const existing = nextClasses[existingIdx];
    nextClasses[existingIdx] = {
      ...existing,
      level: Math.min(20, existing.level + 1),
      subclass: params.subclass !== undefined ? params.subclass : existing.subclass,
    };
  } else {
    nextClasses.push({
      id: params.classId,
      name: params.className,
      hitDie: params.hitDie,
      level: 1,
      subclass: params.subclass ?? '',
    });
  }

  const safeGain = Math.max(1, Math.floor(params.hpGain));
  let updated: PcSheetData = {
    ...sheet,
    classes: nextClasses,
    hp: {
      ...sheet.hp,
      max: sheet.hp.max + safeGain,
      current: sheet.hp.current + safeGain,
    },
  };

  updated = syncClassFeatures(syncSpellSlots(syncHitDice(updated)));

  // Also sync SRD subclass features if a subclass is selected.
  const activeClass = updated.classes.find((c) => c.id === params.classId);
  if (activeClass?.subclass) {
    const subDef = getSubclassesForClass(params.classId).find(
      (s) => s.name.toLowerCase() === activeClass.subclass!.toLowerCase()
    );
    if (subDef) {
      const existingIds = new Set(updated.features.map((f) => f.id));
      const newSubFeatures = subDef.features
        .filter((f) => f.level <= activeClass.level)
        .map((f) => ({
          id: `subclass:${subDef.id}:${f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: f.name,
          kind: 'subclass' as const,
          source: subDef.name,
          level: f.level,
          description: f.description,
          maxUses: f.maxUses ?? 0,
          used: 0,
          recharge: f.recharge,
        }))
        .filter((f) => !existingIds.has(f.id));
      updated = { ...updated, features: [...updated.features, ...newSubFeatures] };
    }
  }

  return updated;
}
