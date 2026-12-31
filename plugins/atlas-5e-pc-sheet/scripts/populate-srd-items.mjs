#!/usr/bin/env node
/* eslint-disable no-restricted-globals */
/**
 * Populates plugins/atlas-5e-pc-sheet/src/data/srdItems.ts with official SRD 5.1 (2014)
 * equipment and magic items fetched from the open-source D&D 5e SRD API:
 *   - https://www.dnd5eapi.co/api/2014/equipment
 *   - https://www.dnd5eapi.co/api/2014/magic-items
 *
 * Usage (from repo root or plugins/atlas-5e-pc-sheet):
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-items.mjs
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-items.mjs --equipment-only
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-items.mjs --magic-only
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-items.mjs --out src/data/srdItems.ts --concurrency 10
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-items.mjs --dry-run
 *
 * Requires Node 18+ (uses built-in fetch; zero external dependencies).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://www.dnd5eapi.co';
const EQUIPMENT_INDEX_URL = `${API_BASE}/api/2014/equipment`;
const MAGIC_INDEX_URL = `${API_BASE}/api/2014/magic-items`;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultOut = path.resolve(__dirname, '../src/data/srdItems.ts');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const equipmentOnly = args.includes('--equipment-only');
const magicOnly = args.includes('--magic-only');
const outIdx = args.indexOf('--out');
const outPath = outIdx !== -1 && args[outIdx + 1] ? path.resolve(args[outIdx + 1]) : defaultOut;
const concIdx = args.indexOf('--concurrency');
const concurrency = Math.max(1, Math.min(25, Number(concIdx !== -1 ? args[concIdx + 1] : 10) || 10));

async function fetchJson(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw new Error(`Failed to fetch ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 300 * attempt));
    }
  }
}

async function fetchAllDetails(items, label) {
  const results = [];
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      const ref = items[idx];
      const detail = await fetchJson(`${API_BASE}${ref.url}`);
      results.push(detail);
      if ((results.length % 50 === 0) || results.length === items.length) {
        console.log(`Fetched ${results.length}/${items.length} ${label}...`);
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function normalizeCost(cost) {
  if (!cost || cost.quantity == null || !cost.unit) return undefined;
  return `${cost.quantity} ${cost.unit}`;
}

function mapEquipmentCategory(item) {
  const cat = String(item.equipment_category?.index ?? '').toLowerCase();
  if (cat === 'weapon') return 'weapon';
  if (cat === 'armor') {
    return String(item.armor_category ?? '').toLowerCase() === 'shield' ? 'shield' : 'armor';
  }
  if (cat === 'tools') return 'tool';
  if (cat === 'potion') return 'potion';
  if (cat === 'scroll') return 'scroll';
  if (cat === 'adventuring-gear' || cat === 'mounts-and-vehicles') return 'gear';
  return 'other';
}

function mapMagicCategory(item) {
  const cat = String(item.equipment_category?.index ?? '').toLowerCase();
  if (cat === 'potion') return 'potion';
  if (cat === 'scroll') return 'scroll';
  if (cat === 'weapon') return 'weapon';
  if (cat === 'armor') return 'armor';
  return 'magic-item';
}

function normalizeRarity(raw) {
  const val = String(raw?.name ?? raw ?? 'common').trim().toLowerCase();
  if (
    val === 'common' ||
    val === 'uncommon' ||
    val === 'rare' ||
    val === 'very rare' ||
    val === 'legendary' ||
    val === 'artifact' ||
    val === 'varies'
  ) {
    return val;
  }
  return 'varies';
}

function extractDescription(rawDesc) {
  if (!Array.isArray(rawDesc)) return '';
  return rawDesc.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function detectAttunement(desc) {
  const match = desc.match(/requires attunement(?:\s+([^).]+))?/i);
  if (!match) return { requiresAttunement: false };
  const note = match[1]?.trim();
  return note ? { requiresAttunement: true, attunementNote: note } : { requiresAttunement: true };
}

function detectCharges(desc) {
  const match = desc.match(/\bhas\s+(\d+)\s+charges?\b/i);
  if (!match) return {};
  const maxCharges = Number(match[1]);
  let chargeRecharge = 'none';
  if (/at dawn/i.test(desc)) chargeRecharge = 'dawn';
  else if (/long rest/i.test(desc)) chargeRecharge = 'long';
  else if (/short rest/i.test(desc)) chargeRecharge = 'short';
  return { maxCharges, chargeRecharge };
}

function equipmentToSeed(item) {
  const category = mapEquipmentCategory(item);
  const desc = extractDescription(item.desc);
  const seed = {
    id: item.index,
    name: item.name,
    category,
    rarity: 'common',
    requiresAttunement: false,
  };

  const cost = normalizeCost(item.cost);
  if (cost) seed.cost = cost;
  if (typeof item.weight === 'number') seed.weight = item.weight;

  if (category === 'weapon') {
    if (item.damage?.damage_dice) seed.damageDice = item.damage.damage_dice;
    if (item.damage?.damage_type?.name) seed.damageType = item.damage.damage_type.name.toLowerCase();
    const isRanged = String(item.weapon_range ?? '').toLowerCase() === 'ranged';
    seed.isRanged = isRanged;
    const props = Array.isArray(item.properties) ? item.properties.map((p) => p.name) : [];
    const hasFinesse = props.some((p) => p.toLowerCase() === 'finesse');
    seed.weaponAbility = isRanged || hasFinesse ? 'dex' : 'str';
    if (item.range?.normal != null) seed.rangeNormalFt = Number(item.range.normal);
    if (item.range?.long != null) seed.rangeLongFt = Number(item.range.long);
    else if (item.throw_range?.long != null) {
      seed.rangeNormalFt = Number(item.throw_range.normal ?? seed.rangeNormalFt ?? 5);
      seed.rangeLongFt = Number(item.throw_range.long);
    } else if (seed.rangeNormalFt != null) {
      seed.rangeLongFt = seed.rangeNormalFt;
    }
    if (props.length > 0) seed.properties = props;
  }

  if (category === 'armor' || category === 'shield') {
    if (item.armor_class?.base != null) seed.armorBaseAc = Number(item.armor_class.base);
    if (typeof item.armor_class?.dex_bonus === 'boolean') seed.armorDexBonus = item.armor_class.dex_bonus;
    if (item.armor_class?.max_bonus != null) seed.armorMaxDex = Number(item.armor_class.max_bonus);
    if (typeof item.stealth_disadvantage === 'boolean') seed.stealthDisadvantage = item.stealth_disadvantage;
    if (item.str_minimum != null && Number(item.str_minimum) > 0) seed.strMinimum = Number(item.str_minimum);
  }

  seed.description =
    desc ||
    [
      item.equipment_category?.name,
      item.armor_category ? `${item.armor_category} armor` : undefined,
      item.category_range,
      Array.isArray(seed.properties) ? seed.properties.join(', ') : undefined,
    ]
      .filter(Boolean)
      .join(' · ') ||
    item.name;

  return seed;
}

function magicItemToSeed(item) {
  const category = mapMagicCategory(item);
  const desc = extractDescription(item.desc);
  const att = detectAttunement(desc);
  const charges = detectCharges(desc);
  const bonusMatch = item.name.match(/\+(\d)\b/);

  const seed = {
    id: `magic-${item.index}`,
    name: item.name,
    category,
    rarity: normalizeRarity(item.rarity),
    requiresAttunement: att.requiresAttunement,
  };
  if (att.attunementNote) seed.attunementNote = att.attunementNote;
  if (bonusMatch) seed.magicBonus = Number(bonusMatch[1]);
  if (charges.maxCharges) {
    seed.maxCharges = charges.maxCharges;
    seed.chargeRecharge = charges.chargeRecharge;
  }
  seed.description = desc || item.name;
  return seed;
}

function serializeSeed(seed) {
  const lines = [];
  for (const [k, v] of Object.entries(seed)) {
    if (v === undefined) continue;
    lines.push(`    ${k}: ${JSON.stringify(v)},`);
  }
  return `  {\n${lines.join('\n')}\n  },`;
}

function buildModuleSource(seeds, eqCount, magicCount) {
  const header = `// Auto-generated by scripts/populate-srd-items.mjs
// Source: D&D 5e SRD 5.1 (2014) API (https://www.dnd5eapi.co)
// Equipment entries: ${eqCount} | Magic item entries: ${magicCount} | Total: ${seeds.length}
import type { AbilityKey, RestType } from '../types';

export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'shield'
  | 'gear'
  | 'magic-item'
  | 'potion'
  | 'scroll'
  | 'tool'
  | 'other';

export type ItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'very rare'
  | 'legendary'
  | 'artifact'
  | 'varies';

export interface ItemEntry {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  requiresAttunement: boolean;
  attunementNote?: string;
  cost?: string;
  weight?: number;
  magicBonus?: number;
  damageDice?: string;
  damageType?: string;
  weaponAbility?: AbilityKey;
  rangeNormalFt?: number;
  rangeLongFt?: number;
  isRanged?: boolean;
  properties?: string[];
  armorBaseAc?: number;
  armorDexBonus?: boolean;
  armorMaxDex?: number;
  stealthDisadvantage?: boolean;
  strMinimum?: number;
  maxCharges?: number;
  chargeRecharge?: RestType;
  description: string;
  source: 'SRD 5.1' | 'Vault';
  sourcePath?: string;
}

export type SrdItemSeed = Omit<ItemEntry, 'source' | 'sourcePath'>;

export const SRD_2014_ITEM_SEEDS: readonly SrdItemSeed[] = [
`;

  const body = seeds.map(serializeSeed).join('\n');
  const footer = `\n];

export const SRD_2014_ITEMS: readonly ItemEntry[] = SRD_2014_ITEM_SEEDS.map((seed) => ({
  ...seed,
  source: 'SRD 5.1',
}));
`;
  return header + body + footer;
}

async function main() {
  const fetchEquipment = !magicOnly;
  const fetchMagic = !equipmentOnly;
  const seeds = [];
  let eqCount = 0;
  let magicCount = 0;

  if (fetchEquipment) {
    console.log(`Loading index: ${EQUIPMENT_INDEX_URL}`);
    const eqIndex = await fetchJson(EQUIPMENT_INDEX_URL);
    const eqDetails = await fetchAllDetails(eqIndex.results ?? [], 'equipment items');
    const eqSeeds = eqDetails.map(equipmentToSeed);
    eqCount = eqSeeds.length;
    seeds.push(...eqSeeds);
  }

  if (fetchMagic) {
    console.log(`Loading index: ${MAGIC_INDEX_URL}`);
    const magicIndex = await fetchJson(MAGIC_INDEX_URL);
    const magicDetails = await fetchAllDetails(magicIndex.results ?? [], 'magic items');
    const magicSeeds = magicDetails.map(magicItemToSeed);
    magicCount = magicSeeds.length;
    seeds.push(...magicSeeds);
  }

  seeds.sort((a, b) => a.name.localeCompare(b.name));

  if (dryRun) {
    console.log(
      `[dry-run] Would write ${seeds.length} items (${eqCount} equipment, ${magicCount} magic items) to ${outPath}`
    );
    return;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buildModuleSource(seeds, eqCount, magicCount), 'utf8');
  console.log(`Wrote ${seeds.length} items (${eqCount} equipment, ${magicCount} magic items) -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
