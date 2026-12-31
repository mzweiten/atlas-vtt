import type { HitDiePool, PcSheetData } from '../types';
import { abilityModifier, totalCharacterLevel } from './abilities';

export interface RestOutcome {
  sheet: PcSheetData;
  hpRecovered: number;
  hitDiceSpent: number;
  hitDiceRecovered: number;
  slotsRecovered: number;
  pactSlotsRecovered: number;
  featuresReset: string[];
}

/** Syncs hit dice pools with the PC's current classes while preserving spent dice. */
export function syncHitDice(sheet: PcSheetData): PcSheetData {
  const totals = new Map<number, number>();
  for (const cls of sheet.classes) {
    if (cls.level <= 0) continue;
    totals.set(cls.hitDie, (totals.get(cls.hitDie) ?? 0) + Math.floor(cls.level));
  }

  const next: Record<string, HitDiePool> = {};
  for (const [die, total] of [...totals.entries()].sort((a, b) => b[0] - a[0])) {
    const key = `d${die}`;
    const prevSpent = sheet.hitDice[key]?.spent ?? 0;
    next[key] = {
      die: die as 6 | 8 | 10 | 12,
      total,
      spent: Math.min(prevSpent, total),
    };
  }

  return { ...sheet, hitDice: next };
}

export function applyDamage(sheet: PcSheetData, amount: number): PcSheetData {
  const dmg = Math.max(0, Math.floor(amount));
  if (dmg === 0) return sheet;

  const absorbed = Math.min(sheet.hp.temp, dmg);
  const remaining = dmg - absorbed;
  const nextCurrent = Math.max(0, sheet.hp.current - remaining);

  return {
    ...sheet,
    hp: {
      ...sheet.hp,
      temp: sheet.hp.temp - absorbed,
      current: nextCurrent,
    },
  };
}

export function applyHealing(sheet: PcSheetData, amount: number): PcSheetData {
  const heal = Math.max(0, Math.floor(amount));
  if (heal === 0) return sheet;
  const nextCurrent = Math.min(sheet.hp.max, sheet.hp.current + heal);
  return {
    ...sheet,
    hp: {
      ...sheet.hp,
      current: nextCurrent,
    },
    deathSaves: nextCurrent > 0 ? { successes: 0, failures: 0 } : sheet.deathSaves,
  };
}

export function setTempHp(sheet: PcSheetData, temp: number): PcSheetData {
  return {
    ...sheet,
    hp: {
      ...sheet.hp,
      temp: Math.max(0, Math.floor(temp)),
    },
  };
}

export function totalHitDiceCounts(sheet: PcSheetData): { total: number; available: number; spent: number } {
  let total = 0;
  let spent = 0;
  for (const pool of Object.values(sheet.hitDice)) {
    total += pool.total;
    spent += pool.spent;
  }
  return { total, spent, available: Math.max(0, total - spent) };
}

/**
 * Performs a 5e (2014) Short Rest:
 * - Spends requested hit dice (using caller-provided roll sum or default average roll) + CON mod per die (min 0 per die).
 * - Resets Pact Magic slots.
 * - Resets features tagged `recharge === 'short'`.
 */
export function performShortRest(
  sheet: PcSheetData,
  diceToSpend: Record<string, number>,
  dieRoller: (die: number) => number = (die) => Math.floor(die / 2) + 1
): RestOutcome {
  const synced = syncHitDice(sheet);
  const conMod = abilityModifier(synced.abilities.con);
  const nextHitDice: Record<string, HitDiePool> = {};
  let hpRecovered = 0;
  let hitDiceSpent = 0;

  for (const [key, pool] of Object.entries(synced.hitDice)) {
    const available = Math.max(0, pool.total - pool.spent);
    const spend = Math.max(0, Math.min(available, Math.floor(diceToSpend[key] ?? 0)));
    for (let i = 0; i < spend; i++) {
      const rolled = dieRoller(pool.die);
      hpRecovered += Math.max(0, rolled + conMod);
    }
    hitDiceSpent += spend;
    nextHitDice[key] = { ...pool, spent: pool.spent + spend };
  }

  const pactSlotsRecovered = synced.pactSlots.used;
  const featuresReset: string[] = [];
  const nextFeatures = synced.features.map((feat) => {
    if (feat.recharge === 'short' && feat.used > 0) {
      featuresReset.push(feat.name);
      return { ...feat, used: 0 };
    }
    return feat;
  });

  const healedSheet = applyHealing(
    {
      ...synced,
      hitDice: nextHitDice,
      pactSlots: { ...synced.pactSlots, used: 0 },
      features: nextFeatures,
    },
    hpRecovered
  );

  return {
    sheet: healedSheet,
    hpRecovered: healedSheet.hp.current - synced.hp.current,
    hitDiceSpent,
    hitDiceRecovered: 0,
    slotsRecovered: 0,
    pactSlotsRecovered,
    featuresReset,
  };
}

/**
 * Performs a 5e (2014) Long Rest:
 * - Restores HP to maximum, clears temp HP & death saves.
 * - Recovers floor(totalLevel / 2) hit dice (minimum 1), largest die first.
 * - Resets all standard spell slots and Pact Magic slots.
 * - Resets features tagged `short`, `long`, or `dawn`.
 */
export function performLongRest(sheet: PcSheetData): RestOutcome {
  const synced = syncHitDice(sheet);
  const totalLevel = totalCharacterLevel(synced.classes);
  const hpRecovered = Math.max(0, synced.hp.max - synced.hp.current);

  let remainingToRecover = Math.max(1, Math.floor(totalLevel / 2));
  let hitDiceRecovered = 0;
  const nextHitDice: Record<string, HitDiePool> = {};

  const sortedEntries = Object.entries(synced.hitDice).sort((a, b) => b[1].die - a[1].die);
  for (const [key, pool] of sortedEntries) {
    const recover = Math.min(pool.spent, remainingToRecover);
    nextHitDice[key] = { ...pool, spent: pool.spent - recover };
    remainingToRecover -= recover;
    hitDiceRecovered += recover;
  }

  let slotsRecovered = 0;
  const nextSpellSlots: PcSheetData['spellSlots'] = {};
  for (const [lvl, tracker] of Object.entries(synced.spellSlots)) {
    slotsRecovered += tracker.used;
    nextSpellSlots[lvl] = { ...tracker, used: 0 };
  }

  const pactSlotsRecovered = synced.pactSlots.used;
  const featuresReset: string[] = [];
  const nextFeatures = synced.features.map((feat) => {
    if ((feat.recharge === 'short' || feat.recharge === 'long' || feat.recharge === 'dawn') && feat.used > 0) {
      featuresReset.push(feat.name);
      return { ...feat, used: 0 };
    }
    return feat;
  });

  return {
    sheet: {
      ...synced,
      hp: { current: synced.hp.max, max: synced.hp.max, temp: 0 },
      deathSaves: { successes: 0, failures: 0 },
      hitDice: nextHitDice,
      spellSlots: nextSpellSlots,
      pactSlots: { ...synced.pactSlots, used: 0 },
      features: nextFeatures,
    },
    hpRecovered,
    hitDiceSpent: 0,
    hitDiceRecovered,
    slotsRecovered,
    pactSlotsRecovered,
    featuresReset,
  };
}
