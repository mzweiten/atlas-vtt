import type { App, TFile } from 'obsidian';
import { SRD_2014_CLASSES } from '../data/srdClasses';
import { SRD_2014_FEATS } from '../data/srdFeats';
import { SRD_2014_SPELLS } from '../data/srdSpells';
import type { CasterKind, FeatureEntry, PluginSettings, RestType, SpellEntry } from '../types';

export interface CustomClassOption {
  id: string;
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  casterKind: CasterKind;
  subclassLabel?: string;
  source: 'SRD 5.1' | 'Vault';
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function asBool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.toLowerCase() === 'true' || value.toLowerCase() === 'yes';
  return fallback;
}

function asRestType(value: unknown): RestType {
  const s = asString(value).toLowerCase();
  if (s === 'short' || s === 'long' || s === 'dawn') return s;
  return 'none';
}

function stripFrontmatter(content: string): string {
  const trimmed = content.trimStart();
  if (!trimmed.startsWith('---')) return trimmed;
  const end = trimmed.indexOf('\n---', 3);
  if (end === -1) return trimmed;
  return trimmed.slice(end + 4).trim();
}

function filesInFolder(app: App, folderPath: string): TFile[] {
  const norm = folderPath.replace(/^\/+|\/+$/g, '');
  if (!norm) return [];
  const prefix = `${norm}/`;
  return app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(prefix));
}

export async function loadAllSpells(app: App, settings: PluginSettings): Promise<SpellEntry[]> {
  const vaultSpells: SpellEntry[] = [];
  for (const file of filesInFolder(app, settings.homebrewSpellsFolder)) {
    const fm = app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm) continue;
    const raw = await app.vault.cachedRead(file);
    const body = stripFrontmatter(raw);
    const name = asString(fm.name, file.basename);
    const id = `vault:${file.path.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    vaultSpells.push({
      id,
      name,
      level: typeof fm.level === 'number' ? fm.level : Number(fm.level ?? 0) || 0,
      school: asString(fm.school, 'Universal'),
      castingTime: asString(fm.casting_time ?? fm.castingTime, '1 action'),
      range: asString(fm.range, 'Self'),
      duration: asString(fm.duration, 'Instantaneous'),
      concentration: asBool(fm.concentration),
      ritual: asBool(fm.ritual),
      classes: asStringArray(fm.classes),
      prepared: asBool(fm.prepared),
      attackOrSave: asString(fm.attack_or_save ?? fm.save, '') || undefined,
      damage: asString(fm.damage, '') || undefined,
      description: asString(fm.description, body.slice(0, 600)),
      source: 'Vault',
      sourcePath: file.path,
    });
  }
  return [...SRD_2014_SPELLS, ...vaultSpells];
}

export async function loadAllFeatsAndFeatures(
  app: App,
  settings: PluginSettings
): Promise<FeatureEntry[]> {
  const custom: FeatureEntry[] = [];
  const sources: Array<{ folder: string; kind: FeatureEntry['kind'] }> = [
    { folder: settings.homebrewFeatsFolder, kind: 'feat' },
    { folder: settings.homebrewFeaturesFolder, kind: 'custom' },
  ];

  for (const { folder, kind } of sources) {
    for (const file of filesInFolder(app, folder)) {
      const fm = app.metadataCache.getFileCache(file)?.frontmatter;
      if (!fm) continue;
      const raw = await app.vault.cachedRead(file);
      const body = stripFrontmatter(raw);
      const maxUses = typeof fm.max_uses === 'number' ? fm.max_uses : Number(fm.maxUses ?? fm.uses ?? 0) || 0;
      custom.push({
        id: `vault:${kind}:${file.path.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: asString(fm.name, file.basename),
        kind,
        source: 'Vault',
        description: asString(fm.description, body.slice(0, 600)),
        maxUses: Math.max(0, maxUses),
        used: 0,
        recharge: asRestType(fm.recharge),
        sourcePath: file.path,
      });
    }
  }

  return [...SRD_2014_FEATS, ...custom];
}

export function loadAllClasses(app: App, settings: PluginSettings): CustomClassOption[] {
  const srd: CustomClassOption[] = SRD_2014_CLASSES.map((c) => ({
    id: c.id,
    name: c.name,
    hitDie: c.hitDie,
    casterKind: c.casterKind,
    subclassLabel: c.subclassLabel,
    source: 'SRD 5.1',
  }));

  const custom: CustomClassOption[] = [];
  for (const file of filesInFolder(app, settings.homebrewClassesFolder)) {
    const fm = app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm) continue;
    const rawDie = Number(fm.hit_die ?? fm.hitDie ?? 8);
    const hitDie = rawDie === 6 || rawDie === 8 || rawDie === 10 || rawDie === 12 ? rawDie : 8;
    const rawCaster = asString(fm.caster_kind ?? fm.casterKind, 'none').toLowerCase();
    const casterKind: CasterKind =
      rawCaster === 'full' || rawCaster === 'half' || rawCaster === 'third' || rawCaster === 'pact'
        ? rawCaster
        : 'none';
    const name = asString(fm.name, file.basename);
    custom.push({
      id: `vault-class:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      hitDie,
      casterKind,
      subclassLabel: asString(fm.subclass_label, 'Subclass'),
      source: 'Vault',
    });
  }

  return [...srd, ...custom];
}
