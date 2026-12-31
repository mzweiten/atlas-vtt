import type { RestType } from '../types';

export interface SubclassFeatureDef {
  level: number;
  name: string;
  description: string;
  recharge: RestType;
  maxUses?: number;
}

export interface SubclassDef {
  id: string;
  classId: string;
  name: string;
  source: 'SRD 5.1' | 'Vault';
  features: SubclassFeatureDef[];
}

/**
 * SRD 5.1 subclasses (one per core 5e 2014 class).
 * Non-SRD subclasses (e.g. Rune Knight, Swashbuckler, etc.) can be created
 * right from the Level-Up wizard as editable Vault notes in `5e/Subclasses/`.
 */
export const SRD_2014_SUBCLASSES: readonly SubclassDef[] = [
  {
    id: 'barbarian:berserker',
    classId: 'barbarian',
    name: 'Path of the Berserker',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Frenzy', recharge: 'none', description: 'Make a single melee weapon attack as a bonus action on each turn while raging; suffer 1 level of exhaustion when rage ends.' },
      { level: 6, name: 'Mindless Rage', recharge: 'none', description: 'Cannot be charmed or frightened while raging.' },
      { level: 10, name: 'Intimidating Presence', recharge: 'none', description: 'Action to frighten a creature within 30 ft (WIS save vs 8 + prof + CHA).' },
      { level: 14, name: 'Retaliation', recharge: 'none', description: 'Reaction to make a melee weapon attack against a creature within 5 ft that damages you.' },
    ],
  },
  {
    id: 'bard:lore',
    classId: 'bard',
    name: 'College of Lore',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Bonus Proficiencies', recharge: 'none', description: 'Gain proficiency with three skills of your choice.' },
      { level: 3, name: 'Cutting Words', recharge: 'none', description: 'Reaction: spend 1 Bardic Inspiration die to subtract from a creature’s attack, ability check, or damage roll within 60 ft.' },
      { level: 6, name: 'Additional Magical Secrets', recharge: 'none', description: 'Learn two spells of your choice from any class.' },
      { level: 14, name: 'Peerless Skill', recharge: 'none', description: 'Spend 1 Bardic Inspiration die to add to your own ability check.' },
    ],
  },
  {
    id: 'cleric:life',
    classId: 'cleric',
    name: 'Life Domain',
    source: 'SRD 5.1',
    features: [
      { level: 1, name: 'Disciple of Life', recharge: 'none', description: 'Healing spells restore an additional 2 + spell level HP.' },
      { level: 2, name: 'Preserve Life (Channel Divinity)', recharge: 'short', description: 'Restore up to 5 × Cleric level HP distributed among creatures within 30 ft (max half their max HP).' },
      { level: 6, name: 'Blessed Healer', recharge: 'none', description: 'When casting a healing spell on another creature, regain 2 + spell level HP yourself.' },
      { level: 8, name: 'Divine Strike', recharge: 'none', description: 'Once per turn deal +1d8 radiant damage on a weapon hit (+2d8 at 14th).' },
      { level: 17, name: 'Supreme Healing', recharge: 'none', description: 'Use maximum possible value on dice rolled for healing spells.' },
    ],
  },
  {
    id: 'druid:land',
    classId: 'druid',
    name: 'Circle of the Land',
    source: 'SRD 5.1',
    features: [
      { level: 2, name: 'Bonus Cantrip', recharge: 'none', description: 'Learn one additional druid cantrip.' },
      { level: 2, name: 'Natural Recovery', recharge: 'long', maxUses: 1, description: 'Once per day on a short rest, recover spell slots with combined levels ≤ ceil(Druid level / 2), none 6th+.' },
      { level: 6, name: "Land's Stride", recharge: 'none', description: 'Ignore nonmagical difficult terrain and gain advantage vs magical plants.' },
      { level: 10, name: "Nature's Ward", recharge: 'none', description: 'Immune to poison, disease, and being charmed/frightened by elementals or fey.' },
      { level: 14, name: "Nature's Sanctuary", recharge: 'none', description: 'Beasts and plants must pass a WIS save to attack you.' },
    ],
  },
  {
    id: 'fighter:champion',
    classId: 'fighter',
    name: 'Champion',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Improved Critical', recharge: 'none', description: 'Weapon attacks score a critical hit on a roll of 19 or 20.' },
      { level: 7, name: 'Remarkable Athlete', recharge: 'none', description: 'Add half proficiency bonus (rounded up) to non-proficient STR/DEX/CON checks.' },
      { level: 10, name: 'Additional Fighting Style', recharge: 'none', description: 'Choose a second Fighting Style.' },
      { level: 15, name: 'Superior Critical', recharge: 'none', description: 'Weapon attacks score a critical hit on a roll of 18–20.' },
      { level: 18, name: 'Survivor', recharge: 'none', description: 'Regain 5 + CON mod HP at start of turn if below half max HP and above 0 HP.' },
    ],
  },
  {
    id: 'monk:open-hand',
    classId: 'monk',
    name: 'Way of the Open Hand',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Open Hand Technique', recharge: 'none', description: 'Flurry of Blows hits can knock prone, push 15 ft, or block reactions.' },
      { level: 6, name: 'Wholeness of Body', recharge: 'long', maxUses: 1, description: 'Action to regain HP equal to 3 × Monk level.' },
      { level: 11, name: 'Tranquility', recharge: 'long', description: 'Gain the effect of a sanctuary spell at the end of a long rest.' },
      { level: 17, name: 'Quivering Palm', recharge: 'none', description: 'Spend 3 ki on a hit to implant lethal vibrations triggered later as an action.' },
    ],
  },
  {
    id: 'paladin:devotion',
    classId: 'paladin',
    name: 'Oath of Devotion',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Sacred Weapon (Channel Divinity)', recharge: 'short', description: 'Add CHA mod to attack rolls with one weapon for 1 minute; emits bright light 20 ft.' },
      { level: 3, name: 'Turn the Unholy (Channel Divinity)', recharge: 'short', description: 'Turn fiends and undead within 30 ft (WIS save).' },
      { level: 7, name: 'Aura of Devotion', recharge: 'none', description: 'You and allies within aura cannot be charmed while conscious.' },
      { level: 15, name: 'Purity of Spirit', recharge: 'none', description: 'Always under the effects of a protection from evil and good spell.' },
      { level: 20, name: 'Holy Nimbus', recharge: 'long', maxUses: 1, description: 'Emit 30 ft bright sunlight for 1 minute; 10 radiant damage per turn to foes.' },
    ],
  },
  {
    id: 'ranger:hunter',
    classId: 'ranger',
    name: 'Hunter',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: "Hunter's Prey", recharge: 'none', description: 'Choose Colossus Slayer (+1d8 once/turn), Giant Killer (reaction attack), or Horde Breaker.' },
      { level: 7, name: 'Defensive Tactics', recharge: 'none', description: 'Choose Escape the Horde, Multiattack Defense, or Steel Will.' },
      { level: 11, name: 'Multiattack', recharge: 'none', description: 'Choose Volley (ranged AoE) or Whirlwind Attack (melee AoE).' },
      { level: 15, name: 'Superior Hunter’s Defense', recharge: 'none', description: 'Choose Evasion, Stand Against the Tide, or Uncanny Dodge.' },
    ],
  },
  {
    id: 'rogue:thief',
    classId: 'rogue',
    name: 'Thief',
    source: 'SRD 5.1',
    features: [
      { level: 3, name: 'Fast Hands', recharge: 'none', description: 'Use Cunning Action to make Sleight of Hand checks, use thieves’ tools, or Use an Object.' },
      { level: 3, name: 'Second-Story Work', recharge: 'none', description: 'Climb at full speed and increase running jump distance by DEX mod feet.' },
      { level: 9, name: 'Supreme Sneak', recharge: 'none', description: 'Advantage on Stealth if moving no more than half speed on the same turn.' },
      { level: 13, name: 'Use Magic Device', recharge: 'none', description: 'Ignore class, race, and level requirements on magic items.' },
      { level: 17, name: "Thief's Reflexes", recharge: 'none', description: 'Take two turns during the first round of combat (second at init − 10).' },
    ],
  },
  {
    id: 'sorcerer:draconic',
    classId: 'sorcerer',
    name: 'Draconic Bloodline',
    source: 'SRD 5.1',
    features: [
      { level: 1, name: 'Draconic Resilience', recharge: 'none', description: '+1 max HP per Sorcerer level; unarmored AC equals 13 + DEX mod.' },
      { level: 6, name: 'Elemental Affinity', recharge: 'none', description: 'Add CHA mod to one damage roll of spells matching your dragon ancestor’s type.' },
      { level: 14, name: 'Dragon Wings', recharge: 'none', description: 'Bonus action to sprout wings for flying speed equal to walking speed.' },
      { level: 18, name: 'Draconic Presence', recharge: 'none', description: 'Action + 5 sorcery points: 60-ft aura of awe or fear for 1 minute.' },
    ],
  },
  {
    id: 'warlock:fiend',
    classId: 'warlock',
    name: 'The Fiend',
    source: 'SRD 5.1',
    features: [
      { level: 1, name: "Dark One's Blessing", recharge: 'none', description: 'Gain temp HP equal to CHA mod + Warlock level when reducing a hostile creature to 0 HP.' },
      { level: 6, name: "Dark One's Own Luck", recharge: 'short', maxUses: 1, description: 'Add 1d10 to an ability check or saving throw.' },
      { level: 10, name: 'Fiendish Resilience', recharge: 'short', description: 'Choose one damage type to gain resistance against until changed (nonmagical/silvered bypasses).' },
      { level: 14, name: 'Hurl Through Hell', recharge: 'long', maxUses: 1, description: 'On a hit, banish target through the Lower Planes for 10d10 psychic damage (non-fiends).' },
    ],
  },
  {
    id: 'wizard:evocation',
    classId: 'wizard',
    name: 'School of Evocation',
    source: 'SRD 5.1',
    features: [
      { level: 2, name: 'Evocation Savant', recharge: 'none', description: 'Half gold and time to copy Evocation spells into your spellbook.' },
      { level: 2, name: 'Sculpt Spells', recharge: 'none', description: 'Protect up to 1 + spell level creatures inside your Evocation spells (auto save, 0 damage).' },
      { level: 6, name: 'Potent Cantrip', recharge: 'none', description: 'Targets saving against your damaging cantrips still take half damage.' },
      { level: 10, name: 'Empowered Evocation', recharge: 'none', description: 'Add INT mod to one damage roll of any Wizard Evocation spell.' },
      { level: 14, name: 'Overchannel', recharge: 'long', maxUses: 1, description: 'Deal maximum damage with a 1st–5th level Wizard spell (subsequent uses deal necrotic damage).' },
    ],
  },
];

export function getSubclassesForClass(classId: string): SubclassDef[] {
  const key = classId.trim().toLowerCase();
  return SRD_2014_SUBCLASSES.filter((s) => s.classId === key);
}

export function buildSubclassVaultTemplate(className: string, subclassName: string): string {
  return `---
type: subclass
class: ${className.toLowerCase()}
name: ${subclassName}
features:
  - level: 3
    name: Example Feature
    recharge: short
    max_uses: 1
    description: Describe the feature effect here.
---

# ${subclassName} (${className})

Edit the frontmatter \`features\` list above to auto-sync this custom subclass into Atlas VTT PC Sheets.
`;
}
