import { App, normalizePath, TFile } from 'obsidian';
import type { ItemCategory, ItemEntry, ItemRarity } from '../data/srdItems';
import type { AbilityKey, FeatureEntry, RestType, WeaponAttack } from '../types';

export const DEFAULT_ITEMS_FOLDER = '5e/Items';

export function slugifyItemName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-item'
  );
}

/**
 * Clones an existing SRD or Vault item template into a fresh editable draft.
 */
export function cloneItemAsTemplate(template: ItemEntry, newName?: string): ItemEntry {
  const name = newName?.trim() || `${template.name} (Custom)`;
  return {
    ...template,
    id: slugifyItemName(name),
    name,
    properties: template.properties ? [...template.properties] : undefined,
    source: 'Vault',
    sourcePath: undefined,
  };
}

/**
 * Converts an ItemEntry into a WeaponAttack ready to push onto a PC sheet's weapons array.
 */
export function itemToWeaponAttack(item: ItemEntry): WeaponAttack {
  return {
    id: item.id || slugifyItemName(item.name),
    name: item.name,
    ability: item.weaponAbility ?? (item.isRanged ? 'dex' : 'str'),
    proficient: true,
    magicBonus: Number(item.magicBonus ?? 0),
    damageDice: item.damageDice?.trim() || '1d6',
    damageType: item.damageType?.trim() || 'bludgeoning',
    rangeNormalFt: Number(item.rangeNormalFt ?? (item.isRanged ? 80 : 5)),
    rangeLongFt: Number(item.rangeLongFt ?? (item.isRanged ? 320 : item.rangeNormalFt ?? 5)),
    isRanged: Boolean(item.isRanged),
    equipped: true,
  };
}

/**
 * Converts an ItemEntry into a tracked FeatureEntry for a PC sheet's features array.
 */
export function itemToFeatureEntry(item: ItemEntry): FeatureEntry {
  const tags = [
    item.category,
    item.rarity,
    item.requiresAttunement ? 'Attunement' : undefined,
    item.cost,
    item.weight != null ? `${item.weight} lb.` : undefined,
  ].filter(Boolean);

  return {
    id: `item-${item.id || slugifyItemName(item.name)}`,
    name: item.name,
    kind: 'item',
    source: tags.join(' · ') || 'Custom Item',
    description: item.description,
    maxUses: Number(item.maxCharges ?? 0),
    used: 0,
    recharge: item.chargeRecharge ?? 'none',
    sourcePath: item.sourcePath,
  };
}

function yamlStr(val: string): string {
  return JSON.stringify(val);
}

/**
 * Serializes an ItemEntry to an Obsidian Markdown note with YAML frontmatter.
 */
export function buildItemMarkdown(item: ItemEntry, templateFromName?: string): string {
  const lines: string[] = [
    '---',
    `type: "5e-item"`,
    `id: ${yamlStr(item.id || slugifyItemName(item.name))}`,
    `name: ${yamlStr(item.name)}`,
    `category: ${yamlStr(item.category)}`,
    `rarity: ${yamlStr(item.rarity)}`,
    `requiresAttunement: ${item.requiresAttunement ? 'true' : 'false'}`,
  ];

  if (item.attunementNote) lines.push(`attunementNote: ${yamlStr(item.attunementNote)}`);
  if (item.cost) lines.push(`cost: ${yamlStr(item.cost)}`);
  if (item.weight != null && !Number.isNaN(item.weight)) lines.push(`weight: ${item.weight}`);
  if (item.magicBonus != null && item.magicBonus !== 0) lines.push(`magicBonus: ${item.magicBonus}`);

  if (item.damageDice) lines.push(`damageDice: ${yamlStr(item.damageDice)}`);
  if (item.damageType) lines.push(`damageType: ${yamlStr(item.damageType)}`);
  if (item.weaponAbility) lines.push(`weaponAbility: ${yamlStr(item.weaponAbility)}`);
  if (item.rangeNormalFt != null) lines.push(`rangeNormalFt: ${item.rangeNormalFt}`);
  if (item.rangeLongFt != null) lines.push(`rangeLongFt: ${item.rangeLongFt}`);
  if (item.isRanged != null) lines.push(`isRanged: ${item.isRanged ? 'true' : 'false'}`);
  if (item.properties && item.properties.length > 0) {
    lines.push(`properties: [${item.properties.map(yamlStr).join(', ')}]`);
  }

  if (item.armorBaseAc != null) lines.push(`armorBaseAc: ${item.armorBaseAc}`);
  if (item.armorDexBonus != null) lines.push(`armorDexBonus: ${item.armorDexBonus ? 'true' : 'false'}`);
  if (item.armorMaxDex != null) lines.push(`armorMaxDex: ${item.armorMaxDex}`);
  if (item.stealthDisadvantage != null) {
    lines.push(`stealthDisadvantage: ${item.stealthDisadvantage ? 'true' : 'false'}`);
  }
  if (item.strMinimum != null && item.strMinimum > 0) lines.push(`strMinimum: ${item.strMinimum}`);

  if (item.maxCharges != null && item.maxCharges > 0) {
    lines.push(`maxCharges: ${item.maxCharges}`);
    lines.push(`chargeRecharge: ${yamlStr(item.chargeRecharge ?? 'dawn')}`);
  }
  if (templateFromName) lines.push(`templateFrom: ${yamlStr(templateFromName)}`);
  lines.push('---', '');

  lines.push(`# ${item.name}`, '');
  const metaParts = [
    `*${item.category.replace('-', ' ')}, ${item.rarity}*`,
    item.requiresAttunement
      ? `*(requires attunement${item.attunementNote ? ` ${item.attunementNote}` : ''})*`
      : undefined,
  ].filter(Boolean);
  lines.push(metaParts.join(' '), '');

  if (item.description) {
    lines.push(item.description.trim(), '');
  }
  return lines.join('\n');
}

function asCategory(val: unknown): ItemCategory {
  const s = (typeof val === 'string' ? val : 'other').toLowerCase();
  const valid: ItemCategory[] = [
    'weapon',
    'armor',
    'shield',
    'gear',
    'magic-item',
    'potion',
    'scroll',
    'tool',
    'other',
  ];
  return (valid.includes(s as ItemCategory) ? s : 'other') as ItemCategory;
}

function asRarity(val: unknown): ItemRarity {
  const s = (typeof val === 'string' ? val : 'common').toLowerCase();
  const valid: ItemRarity[] = [
    'common',
    'uncommon',
    'rare',
    'very rare',
    'legendary',
    'artifact',
    'varies',
  ];
  return (valid.includes(s as ItemRarity) ? s : 'common') as ItemRarity;
}

function asAbility(val: unknown): AbilityKey | undefined {
  const s = (typeof val === 'string' ? val : '').toLowerCase();
  if (s === 'str' || s === 'dex' || s === 'con' || s === 'int' || s === 'wis' || s === 'cha') {
    return s;
  }
  return undefined;
}
function asRestType(val: unknown): RestType {
  const s = (typeof val === 'string' ? val : 'none').toLowerCase();
  if (s === 'short' || s === 'long' || s === 'dawn' || s === 'none') return s;
  return 'none';
}
function asOptionalString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim() ? val : undefined;
}
export async function loadVaultItems(
  app: App,
  folder: string = DEFAULT_ITEMS_FOLDER
): Promise<ItemEntry[]> {
  const normalized = normalizePath(folder);
  const items: ItemEntry[] = [];
  const files = app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(`${normalized}/`));

  for (const file of files) {
    const cache = app.metadataCache.getFileCache(file);
    const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
    const rawContent = await app.vault.cachedRead(file);
    const body = rawContent
      .replace(/^---[\s\S]*?---\s*/, '')
      .replace(/^#\s+.*\n+/, '')
      .trim();

    const name = String(fm.name ?? file.basename);
    items.push({
      id: String(fm.id ?? slugifyItemName(name)),
      name,
      category: asCategory(fm.category),
      rarity: asRarity(fm.rarity),
      requiresAttunement: Boolean(fm.requiresAttunement),
      attunementNote: fm.attunementNote ? String(fm.attunementNote) : undefined,
      cost: fm.cost ? String(fm.cost) : undefined,
      weight: fm.weight != null ? Number(fm.weight) : undefined,
      magicBonus: fm.magicBonus != null ? Number(fm.magicBonus) : undefined,
      damageDice: fm.damageDice ? String(fm.damageDice) : undefined,
      damageType: fm.damageType ? String(fm.damageType) : undefined,
      weaponAbility: asAbility(fm.weaponAbility),
      rangeNormalFt: fm.rangeNormalFt != null ? Number(fm.rangeNormalFt) : undefined,
      rangeLongFt: fm.rangeLongFt != null ? Number(fm.rangeLongFt) : undefined,
      isRanged: fm.isRanged != null ? Boolean(fm.isRanged) : undefined,
      properties: Array.isArray(fm.properties) ? fm.properties.map(String) : undefined,
      armorBaseAc: fm.armorBaseAc != null ? Number(fm.armorBaseAc) : undefined,
      armorDexBonus: fm.armorDexBonus != null ? Boolean(fm.armorDexBonus) : undefined,
      armorMaxDex: fm.armorMaxDex != null ? Number(fm.armorMaxDex) : undefined,
      stealthDisadvantage: fm.stealthDisadvantage != null ? Boolean(fm.stealthDisadvantage) : undefined,
      strMinimum: fm.strMinimum != null ? Number(fm.strMinimum) : undefined,
      maxCharges: fm.maxCharges != null ? Number(fm.maxCharges) : undefined,
      chargeRecharge: asRestType(fm.chargeRecharge),
      description: body || String(fm.description ?? ''),
      source: 'Vault',
      sourcePath: file.path,
    });
  }

  return items.sort((a, b) => a.name.localeCompare(b.name));
}

async function ensureFolderExists(app: App, folderPath: string): Promise<void> {
  const parts = normalizePath(folderPath).split('/').filter(Boolean);
  let current = '';
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(current)) {
      await app.vault.createFolder(current);
    }
  }
}

export async function saveVaultItem(
  app: App,
  item: ItemEntry,
  folder: string = DEFAULT_ITEMS_FOLDER,
  templateFromName?: string
): Promise<TFile> {
  await ensureFolderExists(app, folder);
  const slug = slugifyItemName(item.name);
  let targetPath = normalizePath(`${folder}/${slug}.md`);
  let counter = 2;
  while (app.vault.getAbstractFileByPath(targetPath)) {
    targetPath = normalizePath(`${folder}/${slug}-${counter}.md`);
    counter++;
  }
  const markdown = buildItemMarkdown({ ...item, id: slug }, templateFromName);
  return app.vault.create(targetPath, markdown);
}
