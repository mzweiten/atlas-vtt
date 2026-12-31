import type { Combatant } from '../types';

/**
 * Sorts initiative descending; Lair Actions at initiative 20 explicitly lose ties
 * to creatures with initiative 20 (per 5e 2014 MM p. 11).
 */
export function sortInitiative(combatants: readonly Combatant[]): Combatant[] {
  return [...combatants].sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (Boolean(a.isLairEntry) !== Boolean(b.isLairEntry)) {
      return a.isLairEntry ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
  });
}

export function createLairActionEntry(ownerName: string, actions: Combatant['lairActions'] = []): Combatant {
  return {
    id: `lair:${Date.now()}-${ownerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: `${ownerName} — Lair Actions`,
    side: 'npc',
    initiative: 20,
    ac: 0,
    hp: 0,
    maxHp: 0,
    tempHp: 0,
    cr: '0',
    xp: 0,
    elevationFt: 0,
    xFt: 0,
    yFt: 0,
    conditions: [],
    concentration: false,
    status: 'active',
    isLairEntry: true,
    lairActions:
      actions && actions.length > 0
        ? actions
        : [{ name: 'Trigger lair hazard (init 20, loses ties)', description: 'Choose one lair action; cannot repeat the same effect two rounds in a row.' }],
  };
}

/**
 * Advances to the next active combatant. When a creature with Legendary Actions
 * starts its turn, its `legendaryUsed` resets to 0 automatically.
 */
export function advanceTurn(
  combatants: readonly Combatant[],
  currentIndex: number,
  round: number
): { combatants: Combatant[]; activeIndex: number; round: number; lairTriggered: boolean } {
  const ordered = sortInitiative(combatants);
  if (ordered.length === 0) {
    return { combatants: ordered, activeIndex: 0, round, lairTriggered: false };
  }

  let nextIdx = currentIndex;
  let nextRound = round;
  for (let steps = 0; steps < ordered.length; steps++) {
    nextIdx = (nextIdx + 1) % ordered.length;
    if (nextIdx === 0) nextRound += 1;
    if (ordered[nextIdx].status === 'active') break;
  }

  const active = ordered[nextIdx];
  const updated = ordered.map((c, i) => {
    if (i === nextIdx && (c.legendaryMax ?? 0) > 0) {
      return { ...c, legendaryUsed: 0 };
    }
    return c;
  });

  return {
    combatants: updated,
    activeIndex: nextIdx,
    round: nextRound,
    lairTriggered: Boolean(active.isLairEntry),
  };
}

export function spendLegendaryAction(combatant: Combatant, cost: 1 | 2 | 3): Combatant {
  const max = combatant.legendaryMax ?? 0;
  const used = combatant.legendaryUsed ?? 0;
  if (max <= 0 || used + cost > max) return combatant;
  return { ...combatant, legendaryUsed: used + cost };
}

export function toggleCondition(combatant: Combatant, condition: string): Combatant {
  const has = combatant.conditions.includes(condition);
  return {
    ...combatant,
    conditions: has
      ? combatant.conditions.filter((c) => c !== condition)
      : [...combatant.conditions, condition],
  };
}

/** Calculates exact 3D Euclidean distance in feet including vertical elevation. */
export function distance3dFt(a: Pick<Combatant, 'xFt' | 'yFt' | 'elevationFt'>, b: Pick<Combatant, 'xFt' | 'yFt' | 'elevationFt'>): number {
  const dx = a.xFt - b.xFt;
  const dy = a.yFt - b.yFt;
  const dz = a.elevationFt - b.elevationFt;
  return Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
}
