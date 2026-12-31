import type { AbilityKey } from '../types';

export interface RaceDef {
  id: string;
  name: string;
  speed: string;
  size: 'Small' | 'Medium';
  bonuses: Partial<Record<AbilityKey, number>>;
  languages: string[];
  traits: string[];
  grantsBonusFeat?: boolean;
  isCustomLineage?: boolean;
  source: 'SRD 5.1' | 'Optional (2014+)' | 'Vault';
}

export const SRD_2014_RACES: readonly RaceDef[] = [
  {
    id: 'human',
    name: 'Human',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 },
    languages: ['Common', 'One extra language'],
    traits: ['Versatile (+1 to all ability scores)'],
    source: 'SRD 5.1',
  },
  {
    id: 'human-variant',
    name: 'Human (Variant)',
    speed: '30 ft',
    size: 'Medium',
    bonuses: {},
    languages: ['Common', 'One extra language'],
    traits: ['+1 to two different ability scores', 'One extra skill proficiency', 'One bonus Feat at level 1'],
    grantsBonusFeat: true,
    source: 'Optional (2014+)',
  },
  {
    id: 'custom-lineage',
    name: 'Custom Lineage',
    speed: '30 ft',
    size: 'Medium',
    bonuses: {},
    languages: ['Common', 'One extra language'],
    traits: ['+2 to one ability score', 'One bonus Feat at level 1', 'Darkvision 60 ft OR one skill proficiency'],
    grantsBonusFeat: true,
    isCustomLineage: true,
    source: 'Optional (2014+)',
  },
  {
    id: 'dwarf-hill',
    name: 'Dwarf (Hill)',
    speed: '25 ft',
    size: 'Medium',
    bonuses: { con: 2, wis: 1 },
    languages: ['Common', 'Dwarvish'],
    traits: ['Darkvision 60 ft', 'Dwarven Resilience', 'Dwarven Toughness (+1 HP/level)'],
    source: 'SRD 5.1',
  },
  {
    id: 'dwarf-mountain',
    name: 'Dwarf (Mountain)',
    speed: '25 ft',
    size: 'Medium',
    bonuses: { con: 2, str: 2 },
    languages: ['Common', 'Dwarvish'],
    traits: ['Darkvision 60 ft', 'Dwarven Resilience', 'Light & medium armor proficiency'],
    source: 'SRD 5.1',
  },
  {
    id: 'elf-high',
    name: 'Elf (High)',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { dex: 2, int: 1 },
    languages: ['Common', 'Elvish', 'One extra language'],
    traits: ['Darkvision 60 ft', 'Keen Senses (Perception)', 'Fey Ancestry', 'Trance', '1 Wizard cantrip'],
    source: 'SRD 5.1',
  },
  {
    id: 'elf-wood',
    name: 'Elf (Wood)',
    speed: '35 ft',
    size: 'Medium',
    bonuses: { dex: 2, wis: 1 },
    languages: ['Common', 'Elvish'],
    traits: ['Darkvision 60 ft', 'Keen Senses (Perception)', 'Fey Ancestry', 'Trance', 'Mask of the Wild'],
    source: 'SRD 5.1',
  },
  {
    id: 'halfling-lightfoot',
    name: 'Halfling (Lightfoot)',
    speed: '25 ft',
    size: 'Small',
    bonuses: { dex: 2, cha: 1 },
    languages: ['Common', 'Halfling'],
    traits: ['Lucky (reroll 1s)', 'Brave', 'Halfling Nimbleness', 'Naturally Stealthy'],
    source: 'SRD 5.1',
  },
  {
    id: 'halfling-stout',
    name: 'Halfling (Stout)',
    speed: '25 ft',
    size: 'Small',
    bonuses: { dex: 2, con: 1 },
    languages: ['Common', 'Halfling'],
    traits: ['Lucky (reroll 1s)', 'Brave', 'Halfling Nimbleness', 'Stout Resilience (poison)'],
    source: 'SRD 5.1',
  },
  {
    id: 'dragonborn',
    name: 'Dragonborn',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { str: 2, cha: 1 },
    languages: ['Common', 'Draconic'],
    traits: ['Draconic Ancestry', 'Breath Weapon', 'Damage Resistance'],
    source: 'SRD 5.1',
  },
  {
    id: 'gnome-rock',
    name: 'Gnome (Rock)',
    speed: '25 ft',
    size: 'Small',
    bonuses: { int: 2, con: 1 },
    languages: ['Common', 'Gnomish'],
    traits: ['Darkvision 60 ft', 'Gnome Cunning', "Artificer's Lore", 'Tinker'],
    source: 'SRD 5.1',
  },
  {
    id: 'gnome-forest',
    name: 'Gnome (Forest)',
    speed: '25 ft',
    size: 'Small',
    bonuses: { int: 2, dex: 1 },
    languages: ['Common', 'Gnomish'],
    traits: ['Darkvision 60 ft', 'Gnome Cunning', 'Natural Illusionist (Minor Illusion)', 'Speak with Small Beasts'],
    source: 'SRD 5.1',
  },
  {
    id: 'half-elf',
    name: 'Half-Elf',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { cha: 2 },
    languages: ['Common', 'Elvish', 'One extra language'],
    traits: ['Darkvision 60 ft', 'Fey Ancestry', '+1 to two other abilities', 'Two bonus skill proficiencies'],
    source: 'SRD 5.1',
  },
  {
    id: 'half-orc',
    name: 'Half-Orc',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { str: 2, con: 1 },
    languages: ['Common', 'Orc'],
    traits: ['Darkvision 60 ft', 'Menacing (Intimidation)', 'Relentless Endurance', 'Savage Attacks'],
    source: 'SRD 5.1',
  },
  {
    id: 'tiefling',
    name: 'Tiefling',
    speed: '30 ft',
    size: 'Medium',
    bonuses: { cha: 2, int: 1 },
    languages: ['Common', 'Infernal'],
    traits: ['Darkvision 60 ft', 'Hellish Resistance (fire)', 'Infernal Legacy (Thaumaturgy)'],
    source: 'SRD 5.1',
  },
];

export function buildRaceVaultTemplate(name: string): string {
  return `---
type: race
name: ${name}
speed: 30 ft
size: Medium
bonuses:
  dex: 2
  wis: 1
languages:
  - Common
traits:
  - Darkvision 60 ft
---

# ${name}

Customize ability bonuses, languages, and racial traits above for your campaign.
`;
}
