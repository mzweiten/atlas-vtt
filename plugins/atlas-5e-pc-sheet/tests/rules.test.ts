import { describe, expect, it } from 'vitest';
import { SRD_2014_CLASSES } from '../src/data/srdClasses';
import { createEmptyPcSheet, proficiencyBonus, totalCharacterLevel } from '../src/rules/abilities';
import { syncClassFeatures } from '../src/rules/classFeatures';
import { applyDamage, applyHealing, performLongRest, performShortRest, setTempHp, syncHitDice } from '../src/rules/hpAndRest';
import {
  computeMaxPactMagic,
  computeMaxSpellSlots,
  effectiveSpellcasterLevel,
  spellAttackBonus,
  spellSaveDc,
  syncSpellSlots,
} from '../src/rules/spellcasting';

describe('SRD 5.1 classes coverage', () => {
  it('includes all 12 core 5e (2014) classes', () => {
    const ids = SRD_2014_CLASSES.map((c) => c.id).sort();
    expect(ids).toEqual([
      'barbarian',
      'bard',
      'cleric',
      'druid',
      'fighter',
      'monk',
      'paladin',
      'ranger',
      'rogue',
      'sorcerer',
      'warlock',
      'wizard',
    ]);
  });
});

describe('5e 2014 spellcasting and multiclass math', () => {
  it('computes single-class half-caster and third-caster levels correctly', () => {
    expect(effectiveSpellcasterLevel([{ id: 'paladin', name: 'Paladin', level: 1, hitDie: 10 }])).toBe(0);
    expect(effectiveSpellcasterLevel([{ id: 'paladin', name: 'Paladin', level: 3, hitDie: 10 }])).toBe(2);
    expect(
      effectiveSpellcasterLevel([{ id: 'fighter', name: 'Fighter', subclass: 'Eldritch Knight', level: 3, hitDie: 10 }])
    ).toBe(1);
  });

  it('computes multiclass full + half caster slots per PHB p.165', () => {
    const classes = [
      { id: 'paladin', name: 'Paladin', level: 5, hitDie: 10 as const },
      { id: 'sorcerer', name: 'Sorcerer', level: 2, hitDie: 6 as const },
    ];
    // floor(5/2) + 2 = 4
    expect(effectiveSpellcasterLevel(classes)).toBe(4);
    expect(computeMaxSpellSlots(classes)).toEqual({ '1': 4, '2': 3 });
  });

  it('keeps Warlock Pact Magic separate from standard spell slots', () => {
    const classes = [
      { id: 'wizard', name: 'Wizard', level: 3, hitDie: 6 as const },
      { id: 'warlock', name: 'Warlock', level: 5, hitDie: 8 as const },
    ];
    expect(effectiveSpellcasterLevel(classes)).toBe(3);
    expect(computeMaxSpellSlots(classes)).toEqual({ '1': 4, '2': 2 });
    expect(computeMaxPactMagic(classes)).toEqual({ max: 2, slotLevel: 3 });
  });

  it('computes spell attack bonus and save DC from proficiency + ability mod', () => {
    const sheet = createEmptyPcSheet('Malfisca');
    sheet.classes = [{ id: 'wizard', name: 'Wizard', level: 5, hitDie: 6 }];
    sheet.abilities.int = 18; // +4
    expect(totalCharacterLevel(sheet.classes)).toBe(5);
    expect(proficiencyBonus(5)).toBe(3);
    expect(spellAttackBonus(sheet)).toBe(7);
    expect(spellSaveDc(sheet)).toBe(15);
  });
});

describe('HP, Hit Dice, and Rest recovery', () => {
  it('absorbs damage with temp HP before reducing current HP', () => {
    let sheet = createEmptyPcSheet('Tank');
    sheet.hp = { current: 30, max: 30, temp: 0 };
    sheet = setTempHp(sheet, 8);
    sheet = applyDamage(sheet, 13);
    expect(sheet.hp).toEqual({ current: 25, max: 30, temp: 0 });
    sheet = applyHealing(sheet, 100);
    expect(sheet.hp.current).toBe(30);
  });

  it('executes short rest spending hit dice and resetting Pact Magic & short-rest features', () => {
    let sheet = createEmptyPcSheet('Hexblade');
    sheet.classes = [
      { id: 'fighter', name: 'Fighter', level: 2, hitDie: 10 },
      { id: 'warlock', name: 'Warlock', level: 3, hitDie: 8 },
    ];
    sheet.abilities.con = 14; // +2
    sheet.hp = { current: 10, max: 40, temp: 0 };
    sheet = syncClassFeatures(syncSpellSlots(syncHitDice(sheet)));
    sheet.pactSlots.used = 2;

    // Spend 1 use on Second Wind (short) and 1 on a custom long feature.
    sheet.features = sheet.features.map((f) =>
      f.name === 'Second Wind' ? { ...f, used: 1 } : f
    );
    sheet.features.push({
      id: 'custom-long',
      name: 'Lucky',
      kind: 'feat',
      source: 'Custom',
      description: '3 luck points',
      maxUses: 3,
      used: 2,
      recharge: 'long',
    });

    const outcome = performShortRest(sheet, { d10: 1 }, () => 6);
    expect(outcome.hpRecovered).toBe(8); // 6 + 2 CON
    expect(outcome.hitDiceSpent).toBe(1);
    expect(outcome.sheet.hitDice.d10.spent).toBe(1);
    expect(outcome.pactSlotsRecovered).toBe(2);
    expect(outcome.sheet.pactSlots.used).toBe(0);
    expect(outcome.featuresReset).toContain('Second Wind');
    expect(outcome.sheet.features.find((f) => f.id === 'custom-long')?.used).toBe(2);
  });

  it('executes long rest recovering half hit dice (min 1) largest-first and resetting all pools', () => {
    let sheet = createEmptyPcSheet('Gish');
    sheet.classes = [
      { id: 'paladin', name: 'Paladin', level: 4, hitDie: 10 },
      { id: 'sorcerer', name: 'Sorcerer', level: 2, hitDie: 6 },
    ];
    sheet.hp = { current: 5, max: 45, temp: 4 };
    sheet.deathSaves = { successes: 1, failures: 2 };
    sheet = syncClassFeatures(syncSpellSlots(syncHitDice(sheet)));
    sheet.hitDice.d10.spent = 2;
    sheet.hitDice.d6.spent = 2;
    sheet.spellSlots['1'].used = 3;
    sheet.features = sheet.features.map((f) =>
      f.name === 'Lay on Hands' ? { ...f, used: 15 } : f
    );

    const outcome = performLongRest(sheet);
    expect(outcome.sheet.hp).toEqual({ current: 45, max: 45, temp: 0 });
    expect(outcome.sheet.deathSaves).toEqual({ successes: 0, failures: 0 });
    // Total level 6 => recover 3 HD (2 d10 first, then 1 d6)
    expect(outcome.hitDiceRecovered).toBe(3);
    expect(outcome.sheet.hitDice.d10.spent).toBe(0);
    expect(outcome.sheet.hitDice.d6.spent).toBe(1);
    expect(outcome.sheet.spellSlots['1'].used).toBe(0);
    expect(outcome.sheet.features.find((f) => f.name === 'Lay on Hands')?.used).toBe(0);
  });

  it('upgrades Bardic Inspiration to short-rest recharge at Bard level 5', () => {
    let sheet = createEmptyPcSheet('Aaron');
    sheet.classes = [{ id: 'bard', name: 'Bard', level: 5, hitDie: 8 }];
    sheet.abilities.cha = 18; // +4
    sheet = syncClassFeatures(sheet);
    const bi = sheet.features.find((f) => f.name === 'Bardic Inspiration');
    expect(bi?.maxUses).toBe(4);
    expect(bi?.recharge).toBe('short');
  });
});
