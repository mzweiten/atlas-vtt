#!/usr/bin/env node
/* eslint-disable no-restricted-globals */
/**
 * Populates plugins/atlas-5e-pc-sheet/src/data/srdSpells.ts with all SRD 5.1 (2014) spells
 * fetched from the open-source D&D 5e SRD API (https://www.dnd5eapi.co/api/2014/spells).
 *
 * Usage (from repo root or plugins/atlas-5e-pc-sheet):
 *   node plugins/atlas-5e-pc-sheet/scripts/populate-srd-spells.mjs
 *   node scripts/populate-srd-spells.mjs --out src/data/srdSpells.ts --concurrency 10
 *   node scripts/populate-srd-spells.mjs --dry-run
 *
 * Requires Node 18+ (uses built-in fetch; zero external dependencies).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://www.dnd5eapi.co';
const INDEX_URL = `${API_BASE}/api/2014/spells`;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultOut = path.resolve(__dirname, '../src/data/srdSpells.ts');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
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

function formatAttackOrSave(spell) {
  if (spell.attack_type) {
    const type = spell.attack_type.charAt(0).toUpperCase() + spell.attack_type.slice(1);
    return `${type} Spell Attack`;
  }
  if (spell.dc?.dc_type?.name) {
    return `${spell.dc.dc_type.name} save`;
  }
  return undefined;
}

function formatDamage(spell) {
  if (spell.heal_at_slot_level && typeof spell.heal_at_slot_level === 'object') {
    const baseLevel = String(spell.level || 1);
    const val = spell.heal_at_slot_level[baseLevel] || Object.values(spell.heal_at_slot_level)[0];
    if (val) return `${val} healing`;
  }
  const dmg = spell.damage;
  if (!dmg) return undefined;
  const dice =
    dmg.damage_at_slot_level?.[String(spell.level || 1)] ||
    dmg.damage_at_character_level?.['1'] ||
    (dmg.damage_at_slot_level ? Object.values(dmg.damage_at_slot_level)[0] : undefined) ||
    (dmg.damage_at_character_level ? Object.values(dmg.damage_at_character_level)[0] : undefined);
  if (!dice) return undefined;
  const dmgType = dmg.damage_type?.name ? ` ${dmg.damage_type.name.toLowerCase()}` : '';
  return `${dice}${dmgType}`;
}

function formatDescription(spell) {
  const parts = Array.isArray(spell.desc) ? spell.desc.filter(Boolean) : [];
  let text = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (Array.isArray(spell.higher_level) && spell.higher_level.length > 0) {
    const higher = spell.higher_level.join(' ').replace(/\s+/g, ' ').trim();
    text = `${text} At Higher Levels: ${higher}`.trim();
  }
  return text;
}

function toSpellSeed(spell) {
  const seed = {
    id: spell.index,
    name: spell.name,
    level: Number(spell.level ?? 0),
    school: spell.school?.name ?? 'Universal',
    castingTime: spell.casting_time ?? '1 action',
    range: spell.range ?? 'Self',
    duration: spell.duration ?? 'Instantaneous',
    concentration: Boolean(spell.concentration),
    ritual: Boolean(spell.ritual),
    classes: Array.isArray(spell.classes)
      ? spell.classes.map((c) => String(c.index ?? c.name).toLowerCase())
      : [],
  };

  const attackOrSave = formatAttackOrSave(spell);
  if (attackOrSave) seed.attackOrSave = attackOrSave;

  const damage = formatDamage(spell);
  if (damage) seed.damage = damage;

  seed.description = formatDescription(spell);
  return seed;
}

function serializeSeed(seed) {
  const fields = [
    `id: ${JSON.stringify(seed.id)}`,
    `name: ${JSON.stringify(seed.name)}`,
    `level: ${seed.level}`,
    `school: ${JSON.stringify(seed.school)}`,
    `castingTime: ${JSON.stringify(seed.castingTime)}`,
    `range: ${JSON.stringify(seed.range)}`,
    `duration: ${JSON.stringify(seed.duration)}`,
    `concentration: ${seed.concentration}`,
    `ritual: ${seed.ritual}`,
    `classes: ${JSON.stringify(seed.classes)}`,
  ];
  if (seed.attackOrSave) fields.push(`attackOrSave: ${JSON.stringify(seed.attackOrSave)}`);
  if (seed.damage) fields.push(`damage: ${JSON.stringify(seed.damage)}`);
  fields.push(`description: ${JSON.stringify(seed.description)}`);
  return `  { ${fields.join(', ')} },`;
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await fn(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function main() {
  console.log(`Fetching SRD 5.1 spell index from ${INDEX_URL}...`);
  const index = await fetchJson(INDEX_URL);
  const refs = Array.isArray(index.results) ? index.results : [];
  if (refs.length === 0) {
    throw new Error('Spell index returned 0 spells.');
  }
  console.log(`Found ${refs.length} spells. Fetching details (concurrency=${concurrency})...`);

  let completed = 0;
  const rawSpells = await mapWithConcurrency(refs, concurrency, async (ref) => {
    const url = ref.url.startsWith('http') ? ref.url : `${API_BASE}${ref.url}`;
    const detail = await fetchJson(url);
    completed++;
    if (completed % 50 === 0 || completed === refs.length) {
      console.log(`  Fetched ${completed}/${refs.length}`);
    }
    return detail;
  });

  const seeds = rawSpells
    .map(toSpellSeed)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const grouped = new Map();
  for (const s of seeds) {
    const arr = grouped.get(s.level) ?? [];
    arr.push(s);
    grouped.set(s.level, arr);
  }

  const lines = [
    `import type { SpellEntry } from '../types';`,
    ``,
    `type SrdSpellSeed = Omit<SpellEntry, 'prepared' | 'source' | 'sourcePath'>;`,
    ``,
    `/**`,
    ` * Full D&D 5e (2014 ruleset) SRD 5.1 spell library (${seeds.length} spells).`,
    ` * Generated by scripts/populate-srd-spells.mjs from ${INDEX_URL}.`,
    ` * Additional/homebrew spells load automatically from the configured vault folder.`,
    ` */`,
    `const SEEDS: readonly SrdSpellSeed[] = [`,
  ];

  for (const level of [...grouped.keys()].sort((a, b) => a - b)) {
    const label = level === 0 ? 'Cantrips' : `Level ${level}`;
    const list = grouped.get(level);
    lines.push(`  // ${label} (${list.length})`);
    for (const seed of list) {
      lines.push(serializeSeed(seed));
    }
    lines.push('');
  }

  lines.push(
    `];`,
    ``,
    `export const SRD_2014_SPELLS: readonly SpellEntry[] = SEEDS.map((spell) => ({`,
    `  ...spell,`,
    `  prepared: spell.level === 0,`,
    `  source: 'SRD 5.1',`,
    `}));`,
    ``
  );

  const output = lines.join('\n');
  if (dryRun) {
    console.log(`Dry run complete: would write ${seeds.length} spells (${output.length} bytes) to ${outPath}.`);
    return;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, output, 'utf8');
  console.log(`Wrote ${seeds.length} SRD 5.1 spells to ${outPath}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
