import { describe, expect, it } from 'vitest';
import { SRD_2014_FEATS } from '../src/data/srdFeats';
import {
  buildStartingPcSheet,
  POINT_BUY_BUDGET,
  roll4d6DropLowest,
  STANDARD_ARRAY,
  totalPointBuySpent,
} from '../src/rules/characterCreation';

describe('5e 2014 Character Creation Wizard rules', () => {
  it('matches PHB 27-point buy cost for standard array', () => {
    const spent = totalPointBuySpent({
      str: STANDARD_ARRAY[0], // 15 => 9
      dex: STANDARD_ARRAY[1], // 14 => 7
      con: STANDARD_ARRAY[2], // 13 => 5
      int: STANDARD_ARRAY[3], // 12 => 4
      wis: STANDARD_ARRAY[4], // 10 => 2
      cha: STANDARD_ARRAY[5], // 8 => 0
    });
    expect(spent).toBe(POINT_BUY_BUDGET);
  });

  it('drops the lowest die on 4d6 drop lowest', () => {
    const seq = [0.1, 0.9, 0.5, 0.7]; // rolls: 1, 6, 4, 5 -> drop 1 -> 15
    let i = 0;
    const result = roll4d6DropLowest(() => seq[i++]);
    expect(result.dropped).toBe(1);
    expect(result.total).toBe(15);
  });

  it('applies Tasha-style flexible +2/+1 bonuses, Hill Dwarf HP, and starting weapons', () => {
    const sheet = buildStartingPcSheet({
      name: 'Bram',
      player: 'Mark',
      alignment: 'Lawful Good',
      levelingMode: 'xp',
      raceId: 'dwarf-hill',
      useFlexibleAsi: true,
      flexPlusTwo: 'str',
      flexPlusOne: 'con',
      classId: 'fighter',
      subclassName: '',
      baseAbilities: { str: 15, dex: 12, con: 14, int: 10, wis: 13, cha: 8 },
      backgroundId: 'acolyte',
      selectedSkills: ['athletics'],
      equipmentMode: 'pack',
      languages: ['Common', 'Dwarvish'],
    });
    expect(sheet.abilities.str).toBe(17);
    expect(sheet.abilities.con).toBe(15); // +2 CON mod
    // Fighter d10 (10) + CON (+2) + Hill Dwarf Toughness (+1) = 13
    expect(sheet.hp.max).toBe(13);
    expect(sheet.levelingMode).toBe('xp');
    expect((sheet.weapons ?? []).length).toBeGreaterThan(0);
  });

  it('adds bonus feat at level 1 for Variant Human / Custom Lineage', () => {
    const sheet = buildStartingPcSheet({
      name: 'Vael',
      player: '',
      alignment: 'Neutral',
      levelingMode: 'milestone',
      raceId: 'custom-lineage',
      useFlexibleAsi: false,
      flexPlusTwo: 'dex',
      flexPlusOne: 'wis',
      classId: 'rogue',
      subclassName: '',
      baseAbilities: { str: 8, dex: 15, con: 14, int: 12, wis: 13, cha: 10 },
      backgroundId: 'custom',
      customBgName: 'Urchin',
      selectedSkills: ['stealth'],
      bonusFeat: SRD_2014_FEATS[0],
      equipmentMode: 'pack',
      languages: ['Common'],
    });
    expect(sheet.abilities.dex).toBe(17);
    expect(sheet.features.some((f) => f.name === 'Grappler')).toBe(true);
    expect(sheet.background).toBe('Urchin');
  });
});
