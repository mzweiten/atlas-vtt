import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({
  normalizePath: (p: string) => p.replace(/\\/g, '/').replace(/\/+/g, '/'),
}));
import { SRD_2014_ITEMS } from '../src/data/srdItems';
import {
  buildItemMarkdown,
  cloneItemAsTemplate,
  itemToFeatureEntry,
  itemToWeaponAttack,
  slugifyItemName,
} from '../src/storage/itemVaultStore';

describe('custom item template helpers', () => {
  it('slugifies item names cleanly', () => {
    expect(slugifyItemName('Flame Tongue Longsword +2!')).toBe('flame-tongue-longsword-2');
    expect(slugifyItemName('   ')).toBe('custom-item');
  });

  it('clones an SRD template without mutating the source entry', () => {
    const longsword =
      SRD_2014_ITEMS.find((i) => i.name.toLowerCase() === 'longsword') ??
      SRD_2014_ITEMS.find((i) => i.category === 'weapon')!;
    const clone = cloneItemAsTemplate(longsword, 'Frostbrand Longsword');
    clone.properties?.push('Cold');

    expect(clone.name).toBe('Frostbrand Longsword');
    expect(clone.id).toBe('frostbrand-longsword');
    expect(clone.source).toBe('Vault');
    expect(longsword.properties).not.toContain('Cold');
  });

  it('converts weapon and charged magic items for PC sheet storage', () => {
    const plusOneBase =
      SRD_2014_ITEMS.find((i) => i.name.toLowerCase().includes('weapon, +1')) ??
      SRD_2014_ITEMS.find((i) => i.category === 'weapon')!;
    const plusOne = cloneItemAsTemplate(plusOneBase, 'Stormblade +2');
    plusOne.magicBonus = 2;
    const weapon = itemToWeaponAttack(plusOne);
    expect(weapon.magicBonus).toBe(2);
    expect(weapon.equipped).toBe(true);
    expect(weapon.damageDice.length).toBeGreaterThan(0);

    const wand =
      SRD_2014_ITEMS.find((i) => i.name.toLowerCase() === 'wand of magic missiles') ??
      SRD_2014_ITEMS.find((i) => (i.maxCharges ?? 0) > 0)!;
    const feat = itemToFeatureEntry(wand);
    expect(feat.kind).toBe('item');
    expect(feat.maxUses).toBeGreaterThan(0);
    expect(feat.recharge).toBeDefined();
  });

  it('builds valid YAML frontmatter markdown', () => {
    const cloak =
      SRD_2014_ITEMS.find((i) => i.name.toLowerCase() === 'cloak of protection') ??
      SRD_2014_ITEMS.find((i) => i.requiresAttunement)!;
    const md = buildItemMarkdown(cloneItemAsTemplate(cloak, 'Mantle of the Guard'), cloak.name);
    expect(md).toContain('type: "5e-item"');
    expect(md).toContain('requiresAttunement: true');
    expect(md).toContain(`templateFrom: "${cloak.name}"`);
    expect(md).toContain('# Mantle of the Guard');
  });
});
