import { getSrdClass } from '../data/srdClasses';
import type { FeatureEntry, PcSheetData } from '../types';
import { abilityModifiers, proficiencyBonus, totalCharacterLevel } from './abilities';

/**
 * Populates/updates SRD 5.1 class features for all classes on the sheet
 * while preserving custom/homebrew features, feats, and spent resource counts.
 */
export function syncClassFeatures(sheet: PcSheetData): PcSheetData {
  const totalLevel = totalCharacterLevel(sheet.classes);
  const prof = proficiencyBonus(totalLevel);
  const mods = abilityModifiers(sheet.abilities);

  const existingById = new Map<string, FeatureEntry>();
  for (const feat of sheet.features) {
    existingById.set(feat.id, feat);
  }

  const nextClassFeatureIds = new Set<string>();
  const syncedClassFeatures: FeatureEntry[] = [];

  for (const cls of sheet.classes) {
    const def = getSrdClass(cls.id);
    if (!def) continue;

    for (const f of def.features) {
      if (f.level > cls.level) continue;
      const id = `class:${def.id}:${f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      nextClassFeatureIds.add(id);

      const prev = existingById.get(id);
      const maxUses = f.maxUses
        ? Math.max(0, f.maxUses({ classLevel: cls.level, totalLevel, prof, mods }))
        : 0;

      // Bard Font of Inspiration (lvl 5) upgrades Bardic Inspiration to short-rest recharge.
      const recharge =
        def.id === 'bard' && f.name === 'Bardic Inspiration' && cls.level >= 5
          ? 'short'
          : f.recharge;

      syncedClassFeatures.push({
        id,
        name: f.name,
        kind: 'class',
        source: def.name,
        level: f.level,
        description: f.description,
        maxUses,
        used: Math.min(prev?.used ?? 0, maxUses),
        recharge,
      });
    }
  }

  // Keep all non-class features (feats, subclass, racial, items, custom) and any class features not managed by SRD sync.
  const preserved = sheet.features.filter(
    (feat) => !feat.id.startsWith('class:') && !nextClassFeatureIds.has(feat.id)
  );

  return {
    ...sheet,
    features: [...syncedClassFeatures, ...preserved],
  };
}
