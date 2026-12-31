import type { Combatant, DifficultyRating, EncounterBalanceResult, LootResult, RosterEnemy } from '../types';

/** DMG (2014) p. 82 XP thresholds per character by level 1..20. */
export const XP_THRESHOLDS_BY_LEVEL: Readonly<Record<number, readonly [number, number, number, number]>> = {
  1: [25, 50, 75, 100],
  2: [50, 100, 150, 200],
  3: [75, 150, 225, 400],
  4: [125, 250, 375, 500],
  5: [250, 500, 750, 1100],
  6: [300, 600, 900, 1400],
  7: [350, 750, 1100, 1700],
  8: [450, 900, 1400, 2100],
  9: [550, 1100, 1600, 2400],
  10: [600, 1200, 1900, 2800],
  11: [800, 1600, 2400, 3600],
  12: [1000, 2000, 3000, 4500],
  13: [1100, 2200, 3400, 5100],
  14: [1250, 2500, 3800, 5700],
  15: [1400, 2800, 4300, 6400],
  16: [1600, 3200, 4800, 7200],
  17: [2000, 3900, 5900, 8800],
  18: [2100, 4200, 6300, 9500],
  19: [2400, 4900, 7300, 10900],
  20: [2800, 5700, 8500, 12700],
};

/** 5e (2014) CR to XP table (MM p. 9). */
export const CR_TO_XP: Readonly<Record<string, number>> = {
  '0': 10,
  '1/8': 25,
  '1/4': 50,
  '1/2': 100,
  '1': 200,
  '2': 450,
  '3': 700,
  '4': 1100,
  '5': 1800,
  '6': 2300,
  '7': 2900,
  '8': 3900,
  '9': 5000,
  '10': 5900,
  '11': 7200,
  '12': 8400,
  '13': 10000,
  '14': 11500,
  '15': 13000,
  '16': 15000,
  '17': 18000,
  '18': 20000,
  '19': 22000,
  '20': 25000,
  '21': 33000,
  '22': 41000,
  '23': 50000,
  '24': 62000,
  '25': 75000,
  '26': 90000,
  '27': 105000,
  '28': 120000,
  '29': 135000,
  '30': 155000,
};

export function xpForCr(cr: string): number {
  return CR_TO_XP[cr.trim()] ?? 0;
}

export function crToNumeric(cr: string): number {
  const s = cr.trim();
  if (s === '1/8') return 0.125;
  if (s === '1/4') return 0.25;
  if (s === '1/2') return 0.5;
  return Number(s) || 0;
}

const MULTIPLIER_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5] as const;

/** DMG p. 82 encounter XP multiplier, shifted for small (<3) or large (6+) parties. */
export function encounterMultiplier(enemyCount: number, partySize: number): number {
  if (enemyCount <= 0) return 1;
  let idx = 1; // 1 enemy => x1
  if (enemyCount === 2) idx = 2; // x1.5
  else if (enemyCount <= 6) idx = 3; // x2
  else if (enemyCount <= 10) idx = 4; // x2.5
  else if (enemyCount <= 14) idx = 5; // x3
  else idx = 6; // x4

  if (partySize < 3) idx = Math.min(MULTIPLIER_STEPS.length - 1, idx + 1);
  else if (partySize >= 6) idx = Math.max(0, idx - 1);

  return MULTIPLIER_STEPS[idx];
}

export function evaluateEncounterBalance(
  partyLevels: readonly number[],
  enemies: readonly RosterEnemy[]
): EncounterBalanceResult {
  const partyThresholds = { easy: 0, medium: 0, hard: 0, deadly: 0 };
  for (const raw of partyLevels) {
    const lvl = Math.max(1, Math.min(20, Math.floor(raw)));
    const [e, m, h, d] = XP_THRESHOLDS_BY_LEVEL[lvl];
    partyThresholds.easy += e;
    partyThresholds.medium += m;
    partyThresholds.hard += h;
    partyThresholds.deadly += d;
  }

  let baseXp = 0;
  let enemyCount = 0;
  for (const enemy of enemies) {
    const count = Math.max(0, Math.floor(enemy.count));
    baseXp += xpForCr(enemy.cr) * count;
    enemyCount += count;
  }

  const multiplier = encounterMultiplier(enemyCount, partyLevels.length);
  const adjustedXp = Math.round(baseXp * multiplier);

  let rating: DifficultyRating = 'trivial';
  if (adjustedXp >= partyThresholds.deadly && partyThresholds.deadly > 0) rating = 'deadly';
  else if (adjustedXp >= partyThresholds.hard && partyThresholds.hard > 0) rating = 'hard';
  else if (adjustedXp >= partyThresholds.medium && partyThresholds.medium > 0) rating = 'medium';
  else if (adjustedXp >= partyThresholds.easy && partyThresholds.easy > 0) rating = 'easy';

  return { partyThresholds, baseXp, multiplier, adjustedXp, rating, enemyCount };
}

function rollDice(count: number, sides: number, rng: () => number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    sum += Math.floor(rng() * sides) + 1;
  }
  return sum;
}

const LOOT_ITEMS_LOW = ['2d10 gp gemstone', 'Silvered dagger', 'Potion of Healing', 'Scroll of Identify', 'Ornamental brass goblet'];
const LOOT_ITEMS_MID = ['Potion of Greater Healing', '+1 ammunition (5)', 'Spell Scroll (2nd level)', 'Jeweled brooch (150 gp)', 'Masterwork spyglass'];
const LOOT_ITEMS_HIGH = ['Potion of Superior Healing', 'Spell Scroll (4th level)', 'Ruby pendant (500 gp)', 'Cloak of Protection', '+1 weapon'];
const LOOT_ITEMS_EPIC = ['Potion of Supreme Healing', 'Spell Scroll (6th level)', 'Star sapphire (1,000 gp)', '+2 weapon or shield', 'Ring of Resistance'];

/**
 * Generates DMG-inspired treasure & coin tables scaled to highest CR and mode ('individual' | 'hoard').
 * Defeated enemies only; combatants marked `removed_no_reward` are excluded by the caller.
 */
export function rollTreasure(
  enemies: readonly Pick<Combatant, 'cr'>[],
  mode: 'individual' | 'hoard',
  rng: () => number = Math.random
): LootResult {
  const result: LootResult = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, items: [], totalGpValue: 0 };
  if (enemies.length === 0) return result;

  const maxCr = Math.max(...enemies.map((e) => crToNumeric(e.cr)));
  if (mode === 'individual') {
    for (const enemy of enemies) {
      const cr = crToNumeric(enemy.cr);
      if (cr <= 4) {
        result.cp += rollDice(5, 6, rng);
        result.sp += rollDice(4, 6, rng);
        result.gp += rollDice(1, 6, rng);
      } else if (cr <= 10) {
        result.sp += rollDice(4, 6, rng) * 10;
        result.gp += rollDice(2, 6, rng) * 10;
      } else if (cr <= 16) {
        result.ep += rollDice(1, 6, rng) * 10;
        result.gp += rollDice(2, 6, rng) * 100;
      } else {
        result.gp += rollDice(2, 6, rng) * 1000;
        result.pp += rollDice(1, 6, rng) * 100;
      }
    }
  } else {
    // Hoard table scaled by max CR tier
    if (maxCr <= 4) {
      result.cp = rollDice(6, 6, rng) * 100;
      result.sp = rollDice(3, 6, rng) * 100;
      result.gp = rollDice(2, 6, rng) * 10;
      result.items.push(LOOT_ITEMS_LOW[Math.floor(rng() * LOOT_ITEMS_LOW.length)]);
    } else if (maxCr <= 10) {
      result.cp = rollDice(2, 6, rng) * 100;
      result.sp = rollDice(2, 6, rng) * 1000;
      result.gp = rollDice(6, 6, rng) * 100;
      result.pp = rollDice(3, 6, rng) * 10;
      result.items.push(LOOT_ITEMS_MID[Math.floor(rng() * LOOT_ITEMS_MID.length)]);
      result.items.push(LOOT_ITEMS_LOW[Math.floor(rng() * LOOT_ITEMS_LOW.length)]);
    } else if (maxCr <= 16) {
      result.gp = rollDice(4, 6, rng) * 1000;
      result.pp = rollDice(5, 6, rng) * 100;
      result.items.push(LOOT_ITEMS_HIGH[Math.floor(rng() * LOOT_ITEMS_HIGH.length)]);
      result.items.push(LOOT_ITEMS_MID[Math.floor(rng() * LOOT_ITEMS_MID.length)]);
    } else {
      result.gp = rollDice(12, 6, rng) * 1000;
      result.pp = rollDice(8, 6, rng) * 1000;
      result.items.push(LOOT_ITEMS_EPIC[Math.floor(rng() * LOOT_ITEMS_EPIC.length)]);
      result.items.push(LOOT_ITEMS_HIGH[Math.floor(rng() * LOOT_ITEMS_HIGH.length)]);
    }
  }

  result.totalGpValue = Math.round(
    result.cp * 0.01 + result.sp * 0.1 + result.ep * 0.5 + result.gp + result.pp * 10
  );
  return result;
}

/**
 * Calculates total XP and per-PC share for defeated NPCs ONLY.
 * Enemies with status `removed_no_reward` (e.g. fled, dismissed, story exit) yield 0 XP.
 */
export function calculateCombatXpAward(combatants: readonly Combatant[]): {
  defeatedEnemies: Combatant[];
  totalXp: number;
  pcCount: number;
  xpPerPc: number;
} {
  const defeatedEnemies = combatants.filter(
    (c) => c.side === 'npc' && !c.isLairEntry && c.status === 'defeated'
  );
  const pcs = combatants.filter((c) => c.side === 'pc' && c.status !== 'removed_no_reward');
  const totalXp = defeatedEnemies.reduce((acc, e) => acc + Math.max(0, e.xp), 0);
  const xpPerPc = pcs.length > 0 ? Math.floor(totalXp / pcs.length) : 0;
  return { defeatedEnemies, totalXp, pcCount: pcs.length, xpPerPc };
}
