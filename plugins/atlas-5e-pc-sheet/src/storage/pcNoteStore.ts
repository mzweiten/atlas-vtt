import { normalizePath, TFile, type App } from 'obsidian';
import { createEmptyPcSheet, formatClassSummary, totalCharacterLevel } from '../rules/abilities';
import { syncClassFeatures } from '../rules/classFeatures';
import { syncHitDice } from '../rules/hpAndRest';
import { syncSpellSlots } from '../rules/spellcasting';
import type { PcSheetData } from '../types';

export const FRONTMATTER_KEY = 'atlas_5e_pc';

export function isPcNote(app: App, file: TFile): boolean {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter;
  if (!fm) return false;
  return Boolean(fm[FRONTMATTER_KEY]) || fm.role === 'pc' || fm.atlas_5e_sheet === true;
}

export function listPcNotes(app: App): TFile[] {
  return app.vault.getMarkdownFiles().filter((file) => isPcNote(app, file)).sort((a, b) => a.basename.localeCompare(b.basename));
}

export function readPcFromFrontmatter(fm: Record<string, unknown> | undefined, fallbackName: string): PcSheetData {
  const raw = fm?.[FRONTMATTER_KEY];
  if (raw && typeof raw === 'object') {
    const base = createEmptyPcSheet(fallbackName);
    const merged: PcSheetData = {
      ...base,
      ...(raw as Partial<PcSheetData>),
      abilities: { ...base.abilities, ...((raw as Partial<PcSheetData>).abilities ?? {}) },
      savingThrows: { ...base.savingThrows, ...((raw as Partial<PcSheetData>).savingThrows ?? {}) },
      skills: { ...base.skills, ...((raw as Partial<PcSheetData>).skills ?? {}) },
      hp: { ...base.hp, ...((raw as Partial<PcSheetData>).hp ?? {}) },
      deathSaves: { ...base.deathSaves, ...((raw as Partial<PcSheetData>).deathSaves ?? {}) },
      pactSlots: { ...base.pactSlots, ...((raw as Partial<PcSheetData>).pactSlots ?? {}) },
      classes: Array.isArray((raw as Partial<PcSheetData>).classes) && (raw as Partial<PcSheetData>).classes!.length > 0
        ? (raw as Partial<PcSheetData>).classes!
        : base.classes,
      spells: Array.isArray((raw as Partial<PcSheetData>).spells) ? (raw as Partial<PcSheetData>).spells! : [],
      features: Array.isArray((raw as Partial<PcSheetData>).features) ? (raw as Partial<PcSheetData>).features! : [],
    };
    return syncSpellSlots(syncHitDice(merged));
  }

  // First-time upgrade from a plain note: preserve basic Atlas frontmatter keys if present.
  const empty = createEmptyPcSheet(typeof fm?.name === 'string' && fm.name ? fm.name : fallbackName);
  if (typeof fm?.ac === 'number') empty.armorClass = fm.ac;
  if (typeof fm?.hp === 'number') {
    empty.hp.max = fm.hp;
    empty.hp.current = fm.hp;
  }
  if (typeof fm?.speed === 'string') empty.speed = fm.speed;
  return syncClassFeatures(syncSpellSlots(syncHitDice(empty)));
}

export async function readPcNote(app: App, file: TFile): Promise<PcSheetData> {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter as Record<string, unknown> | undefined;
  return readPcFromFrontmatter(fm, file.basename);
}

export async function writePcNote(app: App, file: TFile, sheet: PcSheetData): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
    fm.role = 'pc';
    fm.atlas_5e_sheet = true;
    fm.name = sheet.name;
    fm.class = formatClassSummary(sheet.classes);
    fm.level = totalCharacterLevel(sheet.classes);
    fm.ac = sheet.armorClass;
    fm.hp = sheet.hp.current;
    fm.hp_max = sheet.hp.max;
    fm.hp_temp = sheet.hp.temp;
    fm.speed = sheet.speed;
    fm[FRONTMATTER_KEY] = sheet;
  });
  (app.workspace as unknown as { trigger(name: string, payload?: unknown): void }).trigger('atlas-5e:data-updated', { notePath: file.path, sheet });
}

export async function createPcNote(app: App, folder: string, name: string): Promise<TFile> {
  const cleanFolder = normalizePath(folder.trim() || 'PCs');
  const safeName = name.trim().replace(/[\\/:*?"<>|]/g, '-') || 'New Character';
  if (!app.vault.getAbstractFileByPath(cleanFolder)) {
    await app.vault.createFolder(cleanFolder);
  }
  let targetPath = normalizePath(`${cleanFolder}/${safeName}.md`);
  let suffix = 2;
  while (app.vault.getAbstractFileByPath(targetPath)) {
    targetPath = normalizePath(`${cleanFolder}/${safeName} ${suffix}.md`);
    suffix++;
  }
  const sheet = syncClassFeatures(syncSpellSlots(syncHitDice(createEmptyPcSheet(safeName))));
  const file = await app.vault.create(targetPath, `# ${safeName}\n\n`);
  await writePcNote(app, file, sheet);
  return file;
}
