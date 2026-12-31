import { describe, expect, it } from 'vitest';
import { findImpactedCombatants, isCombatantInAoe } from '../src/rules/aoeGeometry';
import { calculateCombatXpAward, evaluateEncounterBalance, rollTreasure } from '../src/rules/balancer';
import { advanceTurn, createLairActionEntry, distance3dFt, sortInitiative, spendLegendaryAction } from '../src/rules/combatEngine';
import type { Combatant } from '../src/types';

function makeCombatant(overrides: Partial<Combatant>): Combatant {
  return {
    id: overrides.id ?? 'c1',
    name: overrides.name ?? 'Test',
    side: overrides.side ?? 'npc',
    initiative: overrides.initiative ?? 10,
    ac: 14,
    hp: 30,
    maxHp: 30,
    tempHp: 0,
    cr: '1',
    xp: 200,
    elevationFt: 0,
    xFt: 0,
    yFt: 0,
    conditions: [],
    concentration: false,
    status: 'active',
    ...overrides,
  };
}

describe('Encounter Balancer & Loot', () => {
  it('computes Easy/Medium/Hard/Deadly thresholds and adjusted XP', () => {
    const res = evaluateEncounterBalance(
      [5, 5, 5, 5],
      [{ id: 'e1', name: 'Ogre', cr: '2', count: 3, ac: 11, maxHp: 59 }]
    );
    // 3 Ogres = 1350 base XP * 2 = 2700 adjusted (Hard for four level-5 PCs: 2000/3000)
    expect(res.baseXp).toBe(1350);
    expect(res.multiplier).toBe(2);
    expect(res.adjustedXp).toBe(2700);
    expect(res.rating).toBe('medium'); // Hard threshold for 4x5 is 3000
  });

  it('excludes enemies marked removed_no_reward from XP award', () => {
    const list = [
      makeCombatant({ id: 'p1', name: 'Ben', side: 'pc' }),
      makeCombatant({ id: 'p2', name: 'Aaron', side: 'pc' }),
      makeCombatant({ id: 'n1', name: 'Killed Bugbear', cr: '1', xp: 200, status: 'defeated' }),
      makeCombatant({ id: 'n2', name: 'Fled Goblin', cr: '1/4', xp: 50, status: 'removed_no_reward' }),
    ];
    const award = calculateCombatXpAward(list);
    expect(award.totalXp).toBe(200);
    expect(award.xpPerPc).toBe(100);
  });

  it('rolls individual and hoard treasure', () => {
    const loot = rollTreasure([{ cr: '5' }], 'hoard', () => 0.5);
    expect(loot.gp).toBeGreaterThan(0);
    expect(loot.items.length).toBeGreaterThan(0);
  });
});

describe('Combat Engine: Lair, Legendary, and 3D Elevation', () => {
  it('orders Lair Action at initiative 20 losing ties to creatures at 20', () => {
    const hero = makeCombatant({ id: 'h', name: 'Lucas', side: 'pc', initiative: 20 });
    const lair = createLairActionEntry('Red Dragon');
    const ordered = sortInitiative([lair, hero]);
    expect(ordered[0].id).toBe('h');
    expect(ordered[1].isLairEntry).toBe(true);
  });

  it('resets Legendary Actions when the creature starts its turn', () => {
    const boss = makeCombatant({ id: 'b', name: 'Dragon', initiative: 18, legendaryMax: 3, legendaryUsed: 2 });
    const pc = makeCombatant({ id: 'p', name: 'PC', side: 'pc', initiative: 22 });
    const spent = spendLegendaryAction(boss, 1);
    expect(spent.legendaryUsed).toBe(3);

    const next = advanceTurn([pc, spent], 0, 1);
    expect(next.combatants[1].legendaryUsed).toBe(0);
  });

  it('computes 3D Euclidean distance including vertical elevation', () => {
    const ground = makeCombatant({ xFt: 0, yFt: 0, elevationFt: 0 });
    const flying = makeCombatant({ xFt: 30, yFt: 0, elevationFt: 40 });
    expect(distance3dFt(ground, flying)).toBe(50);
  });
});

describe('AoE Templates Hit-Testing', () => {
  it('hits targets inside Cone, Line, Cube, Cylinder, and Freeform polygon', () => {
    expect(
      isCombatantInAoe({ xFt: 20, yFt: 5, elevationFt: 0 }, {
        shape: 'cone', originX: 0, originY: 0, elevationFt: 0, angleDeg: 0, lengthFt: 30, widthOrRadiusFt: 0, heightFt: 0, polygon: [],
      })
    ).toBe(true);

    expect(
      isCombatantInAoe({ xFt: 25, yFt: 2, elevationFt: 0 }, {
        shape: 'line', originX: 0, originY: 0, elevationFt: 0, angleDeg: 0, lengthFt: 60, widthOrRadiusFt: 5, heightFt: 0, polygon: [],
      })
    ).toBe(true);

    expect(
      isCombatantInAoe({ xFt: 10, yFt: 5, elevationFt: 10 }, {
        shape: 'cube', originX: 0, originY: 0, elevationFt: 0, angleDeg: 0, lengthFt: 20, widthOrRadiusFt: 20, heightFt: 20, polygon: [],
      })
    ).toBe(true);

    expect(
      isCombatantInAoe({ xFt: 10, yFt: 10, elevationFt: 30 }, {
        shape: 'cylinder', originX: 0, originY: 0, elevationFt: 0, angleDeg: 0, lengthFt: 0, widthOrRadiusFt: 20, heightFt: 40, polygon: [],
      })
    ).toBe(true);

    const hits = findImpactedCombatants(
      [
        makeCombatant({ id: 'in', name: 'Inside', xFt: 10, yFt: 10, elevationFt: 0 }),
        makeCombatant({ id: 'out', name: 'Outside', xFt: 80, yFt: 80, elevationFt: 0 }),
      ],
      {
        shape: 'freeform',
        originX: 0,
        originY: 0,
        elevationFt: 0,
        angleDeg: 0,
        lengthFt: 0,
        widthOrRadiusFt: 0,
        heightFt: 0,
        polygon: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }],
      }
    );
    expect(hits.map((h) => h.id)).toEqual(['in']);
  });
});
