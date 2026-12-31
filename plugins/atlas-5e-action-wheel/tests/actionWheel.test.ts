import { describe, expect, it } from 'vitest';
import { evaluateAttack, evaluateSave } from '../src/rules/attackEval';
import type { TokenActorSnapshot, WheelActionItem } from '../src/types';

function makeActor(overrides: Partial<TokenActorSnapshot> = {}): TokenActorSnapshot {
  return {
    id: overrides.id ?? 'a1',
    name: overrides.name ?? 'Hero',
    side: overrides.side ?? 'pc',
    xFt: 0,
    yFt: 0,
    elevationFt: 0,
    ac: 15,
    conditions: [],
    proficiencyBonus: 3,
    abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    savingThrows: { str: true, dex: false, con: true, int: false, wis: false, cha: false },
    ...overrides,
  };
}

describe('5e Action Wheel attack & range evaluation', () => {
  it('computes normal attack bonus (ability mod + prof + magic)', () => {
    const attacker = makeActor({ abilities: { str: 18, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, proficiencyBonus: 3 });
    const target = makeActor({ id: 't1', xFt: 5 });
    const sword: WheelActionItem = {
      id: 'w1',
      name: '+1 Longsword',
      kind: 'weapon',
      isRanged: false,
      rangeNormalFt: 5,
      rangeLongFt: 5,
      ability: 'str',
      proficient: true,
      magicBonus: 1,
    };
    const ev = evaluateAttack(attacker, target, sword);
    expect(ev.attackBonus).toBe(8); // +4 STR +3 prof +1 magic
    expect(ev.rangeBand).toBe('melee');
    expect(ev.rollMode).toBe('normal');
    expect(ev.formula).toBe('1d20+8');
  });

  it('applies disadvantage at long range and cancels with advantage', () => {
    const attacker = makeActor();
    const target = makeActor({ id: 't1', xFt: 100 });
    const bow: WheelActionItem = {
      id: 'w2',
      name: 'Shortbow',
      kind: 'weapon',
      isRanged: true,
      rangeNormalFt: 80,
      rangeLongFt: 320,
      ability: 'dex',
      proficient: true,
    };
    expect(evaluateAttack(attacker, target, bow).rollMode).toBe('disadvantage');

    const advAttacker = makeActor({ conditions: ['Invisible'] });
    expect(evaluateAttack(advAttacker, target, bow).rollMode).toBe('normal');
  });

  it('handles Prone targets: advantage within 5 ft, disadvantage beyond 5 ft', () => {
    const attacker = makeActor();
    const closeTarget = makeActor({ id: 't1', xFt: 5, conditions: ['Prone'] });
    const farTarget = makeActor({ id: 't2', xFt: 30, conditions: ['Prone'] });
    const melee: WheelActionItem = { id: 'm', name: 'Sword', kind: 'weapon', isRanged: false, rangeNormalFt: 5, rangeLongFt: 5, ability: 'str' };
    const ranged: WheelActionItem = { id: 'r', name: 'Bow', kind: 'weapon', isRanged: true, rangeNormalFt: 80, rangeLongFt: 320, ability: 'dex' };
    expect(evaluateAttack(attacker, closeTarget, melee).rollMode).toBe('advantage');
    expect(evaluateAttack(attacker, farTarget, ranged).rollMode).toBe('disadvantage');
  });

  it('auto-fails STR/DEX saves when Paralyzed and gives disadvantage on DEX saves when Restrained', () => {
    const paralyzed = makeActor({ conditions: ['Paralyzed'] });
    const restrained = makeActor({ conditions: ['Restrained'] });
    expect(evaluateSave(paralyzed, 'dex', 15).autoFail).toBe(true);
    expect(evaluateSave(restrained, 'dex', 15).rollMode).toBe('disadvantage');
  });
});
