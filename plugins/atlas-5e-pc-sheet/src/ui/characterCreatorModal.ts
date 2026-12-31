import { App, Modal, Notice, TFile, normalizePath } from 'obsidian';
import { CLASS_STARTING_GOLD_DICE, SRD_2014_BACKGROUNDS } from '../data/srdBackgrounds';
import { SRD_2014_CLASSES } from '../data/srdClasses';
import { SRD_2014_FEATS } from '../data/srdFeats';
import { buildRaceVaultTemplate, SRD_2014_RACES } from '../data/srdRaces';
import { getSubclassesForClass } from '../data/srdSubclasses';
import { abilityModifier, formatSigned } from '../rules/abilities';
import {
  buildStartingPcSheet,
  computeFinalAbilities,
  POINT_BUY_BUDGET,
  roll4d6DropLowest,
  STANDARD_ARRAY,
  totalPointBuySpent,
  type CharacterCreationDraft,
  type RolledAbilityResult,
} from '../rules/characterCreation';
import { writePcNote } from '../storage/pcNoteStore';
import {
  ABILITY_KEYS,
  ABILITY_LABELS,
  SKILLS_5E_2014,
  type AbilityKey,
  type PluginSettings,
} from '../types';

type StatMethod = 'standard' | 'pointbuy' | 'roll' | 'manual';

export class CharacterCreatorModal extends Modal {
  private step = 0;
  private statMethod: StatMethod = 'standard';
  private rolledResults: RolledAbilityResult[] = [];
  private draft: CharacterCreationDraft;

  constructor(
    app: App,
    private readonly settings: PluginSettings,
    private readonly onCreated: (file: TFile) => void
  ) {
    super(app);
    this.draft = {
      name: '',
      player: '',
      alignment: 'Neutral Good',
      levelingMode: 'milestone',
      raceId: 'human',
      useFlexibleAsi: false,
      flexPlusTwo: 'str',
      flexPlusOne: 'con',
      classId: 'fighter',
      subclassName: '',
      baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
      backgroundId: 'acolyte',
      selectedSkills: ['athletics', 'perception'],
      equipmentMode: 'pack',
      languages: ['Common'],
    };
  }

  onOpen(): void {
    this.modalEl.addClass('a5e-full-modal');
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('h2', { text: 'Character Creation Wizard (5e 2014)' });

    const steps = ['1. Race & Concept', '2. Class', '3. Ability Scores', '4. Background & Feat', '5. Gear & Review'];
    const tabBar = contentEl.createDiv({ cls: 'a5e-tabs' });
    steps.forEach((label, idx) => {
      const b = tabBar.createEl('button', {
        text: label,
        cls: idx === this.step ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
      });
      b.onclick = () => {
        this.step = idx;
        this.render();
      };
    });

    const body = contentEl.createDiv({ cls: 'a5e-tab-body' });
    if (this.step === 0) this.renderConceptAndRace(body);
    else if (this.step === 1) this.renderClass(body);
    else if (this.step === 2) this.renderAbilities(body);
    else if (this.step === 3) this.renderBackgroundAndFeat(body);
    else this.renderReview(body);

    const footer = contentEl.createDiv({ cls: 'a5e-modal-footer' });
    if (this.step > 0) {
      const back = footer.createEl('button', { text: '← Back' });
      back.onclick = () => {
        this.step--;
        this.render();
      };
    }
    if (this.step < steps.length - 1) {
      const next = footer.createEl('button', { text: 'Next →', cls: 'mod-cta' });
      next.onclick = () => {
        this.step++;
        this.render();
      };
    } else {
      const create = footer.createEl('button', { text: 'Create PC Note', cls: 'mod-cta' });
      create.onclick = () => void this.finalize();
    }
  }

  private renderConceptAndRace(el: HTMLElement): void {
    const grid = el.createDiv({ cls: 'a5e-form-grid' });
    this.textInput(grid, 'Character Name', this.draft.name, 'e.g. Malfisca', (v) => (this.draft.name = v));
    this.textInput(grid, 'Player Name', this.draft.player, 'Optional', (v) => (this.draft.player = v));
    this.textInput(grid, 'Alignment', this.draft.alignment, 'Neutral Good', (v) => (this.draft.alignment = v));

    const lvlWrap = grid.createDiv({ cls: 'a5e-field' });
    lvlWrap.createDiv({ text: 'Leveling Mode', cls: 'a5e-label' });
    const lvlSel = lvlWrap.createEl('select', { cls: 'a5e-select' });
    for (const m of ['milestone', 'xp'] as const) {
      const o = lvlSel.createEl('option', { value: m, text: m === 'xp' ? 'Experience Points (XP)' : 'Milestone' });
      if (this.draft.levelingMode === m) o.selected = true;
    }
    lvlSel.onchange = () => {
      this.draft.levelingMode = lvlSel.value as 'milestone' | 'xp';
    };

    el.createEl('h3', { text: 'Race / Lineage' });
    const rRow = el.createDiv({ cls: 'a5e-inline-controls' });
    const rSel = rRow.createEl('select', { cls: 'a5e-select' });
    for (const r of SRD_2014_RACES) {
      const o = rSel.createEl('option', { value: r.id, text: `${r.name} (${r.source})` });
      if (r.id === this.draft.raceId) o.selected = true;
    }
    rSel.onchange = () => {
      this.draft.raceId = rSel.value;
      const race = SRD_2014_RACES.find((x) => x.id === rSel.value);
      if (race) this.draft.languages = [...race.languages];
      this.render();
    };

    const newRaceBtn = rRow.createEl('button', { text: 'New Race Note', cls: 'a5e-btn-sm' });
    newRaceBtn.onclick = async () => {
      const folder = normalizePath('5e/Races');
      if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
      const path = normalizePath(`${folder}/Custom Race.md`);
      if (!this.app.vault.getAbstractFileByPath(path)) {
        await this.app.vault.create(path, buildRaceVaultTemplate('Custom Race'));
      }
      new Notice(`Race template ready at ${path}`);
    };

    const race = SRD_2014_RACES.find((x) => x.id === this.draft.raceId)!;
    el.createEl('p', {
      cls: 'a5e-muted a5e-small',
      text: `Speed: ${race.speed} · Size: ${race.size} · Traits: ${race.traits.join(' • ')}`,
    });

    // Tasha's flexible ability score toggle
    const flexRow = el.createDiv({ cls: 'a5e-inline-controls' });
    const cb = flexRow.createEl('input', { type: 'checkbox' });
    cb.checked = this.draft.useFlexibleAsi;
    cb.onchange = () => {
      this.draft.useFlexibleAsi = cb.checked;
      this.render();
    };
    flexRow.createSpan({ text: "Use flexible Tasha's-style +2 / +1 ability bonuses", cls: 'a5e-small' });

    if (this.draft.useFlexibleAsi || race.id === 'custom-lineage' || race.id === 'human-variant') {
      const bRow = el.createDiv({ cls: 'a5e-inline-controls' });
      const labelA = race.id === 'human-variant' ? '+1 to:' : '+2 to:';
      bRow.createSpan({ text: labelA, cls: 'a5e-small a5e-bold' });
      const s1 = bRow.createEl('select', { cls: 'a5e-select' });
      for (const k of ABILITY_KEYS) {
        const o = s1.createEl('option', { value: k, text: ABILITY_LABELS[k] });
        if (k === this.draft.flexPlusTwo) o.selected = true;
      }
      s1.onchange = () => {
        this.draft.flexPlusTwo = s1.value as AbilityKey;
      };

      if (race.id !== 'custom-lineage') {
        bRow.createSpan({ text: '+1 to:', cls: 'a5e-small a5e-bold' });
        const s2 = bRow.createEl('select', { cls: 'a5e-select' });
        for (const k of ABILITY_KEYS) {
          const o = s2.createEl('option', { value: k, text: ABILITY_LABELS[k] });
          if (k === this.draft.flexPlusOne) o.selected = true;
        }
        s2.onchange = () => {
          this.draft.flexPlusOne = s2.value as AbilityKey;
        };
      }
    }
  }

  private renderClass(el: HTMLElement): void {
    const cls = SRD_2014_CLASSES.find((c) => c.id === this.draft.classId) ?? SRD_2014_CLASSES[0];
    const cSel = el.createEl('select', { cls: 'a5e-select' });
    for (const c of SRD_2014_CLASSES) {
      const o = cSel.createEl('option', { value: c.id, text: `${c.name} (d${c.hitDie}, saves: ${c.savingThrows.map((s) => ABILITY_LABELS[s]).join('/')})` });
      if (c.id === cls.id) o.selected = true;
    }
    cSel.onchange = () => {
      this.draft.classId = cSel.value;
      this.draft.subclassName = '';
      this.render();
    };

    if (cls.subclassLevel === 1) {
      el.createEl('h4', { text: `${cls.subclassLabel} (chosen at level 1)` });
      const subInput = el.createEl('input', {
        type: 'text',
        placeholder: cls.srdSubclass,
        value: this.draft.subclassName,
        cls: 'a5e-input',
      });
      subInput.setAttr('list', 'a5e-cc-subclasses');
      const dl = el.createEl('datalist', { attr: { id: 'a5e-cc-subclasses' } });
      for (const s of getSubclassesForClass(cls.id)) dl.createEl('option', { value: s.name });
      subInput.onchange = () => {
        this.draft.subclassName = subInput.value.trim();
      };
    }

    el.createEl('h4', { text: 'Additional Skill Proficiencies' });
    const skGrid = el.createDiv({ cls: 'a5e-inline-controls' });
    for (const sk of SKILLS_5E_2014) {
      const active = this.draft.selectedSkills.includes(sk.key);
      const chip = skGrid.createEl('button', {
        text: active ? `✓ ${sk.label}` : sk.label,
        cls: active ? 'a5e-tag a5e-tag-accent' : 'a5e-tag',
      });
      chip.onclick = () => {
        this.draft.selectedSkills = active
          ? this.draft.selectedSkills.filter((k) => k !== sk.key)
          : [...this.draft.selectedSkills, sk.key];
        this.render();
      };
    }
  }

  private renderAbilities(el: HTMLElement): void {
    const modeRow = el.createDiv({ cls: 'a5e-inline-controls' });
    const methods: Array<{ id: StatMethod; label: string }> = [
      { id: 'standard', label: 'Standard Array' },
      { id: 'pointbuy', label: 'Point Buy (27)' },
      { id: 'roll', label: 'Auto-Roll (4d6 drop lowest)' },
      { id: 'manual', label: 'Manual Entry' },
    ];
    for (const m of methods) {
      const btn = modeRow.createEl('button', {
        text: m.label,
        cls: this.statMethod === m.id ? 'a5e-btn-sm mod-cta' : 'a5e-btn-sm',
      });
      btn.onclick = () => {
        this.statMethod = m.id;
        if (m.id === 'standard') {
          ABILITY_KEYS.forEach((k, i) => (this.draft.baseAbilities[k] = STANDARD_ARRAY[i]));
        } else if (m.id === 'pointbuy') {
          ABILITY_KEYS.forEach((k) => (this.draft.baseAbilities[k] = 8));
        } else if (m.id === 'roll') {
          this.rollAllAbilities();
        }
        this.render();
      };
    }

    if (this.statMethod === 'roll') {
      const reroll = modeRow.createEl('button', { text: 'Re-roll All', cls: 'a5e-btn-sm' });
      reroll.onclick = () => {
        this.rollAllAbilities();
        this.render();
      };
      if (this.rolledResults.length > 0) {
        el.createEl('p', {
          cls: 'a5e-muted a5e-small',
          text: `Rolls: ${this.rolledResults.map((r) => `${r.total} [${r.dice.join(',')} drop ${r.dropped}]`).join(' · ')}`,
        });
      }
    }

    if (this.statMethod === 'pointbuy') {
      const spent = totalPointBuySpent(this.draft.baseAbilities);
      el.createEl('p', {
        cls: spent > POINT_BUY_BUDGET ? 'a5e-small a5e-disadv' : 'a5e-small a5e-bold',
        text: `Point Buy Remaining: ${POINT_BUY_BUDGET - spent} / ${POINT_BUY_BUDGET}`,
      });
    }

    const finals = computeFinalAbilities(this.draft);
    const grid = el.createDiv({ cls: 'a5e-ability-grid' });
    for (const k of ABILITY_KEYS) {
      const card = grid.createDiv({ cls: 'a5e-ability-card' });
      card.createDiv({ text: ABILITY_LABELS[k], cls: 'a5e-label' });
      const inp = card.createEl('input', {
        type: 'number',
        value: String(this.draft.baseAbilities[k]),
        cls: 'a5e-ability-input',
      });
      inp.min = this.statMethod === 'pointbuy' ? '8' : '3';
      inp.max = this.statMethod === 'pointbuy' ? '15' : '20';
      inp.onchange = () => {
        const min = this.statMethod === 'pointbuy' ? 8 : 3;
        const max = this.statMethod === 'pointbuy' ? 15 : 20;
        this.draft.baseAbilities[k] = Math.max(min, Math.min(max, Number(inp.value) || 10));
        this.render();
      };
      card.createDiv({
        text: `Final ${finals[k]} (${formatSigned(abilityModifier(finals[k]))})`,
        cls: 'a5e-muted a5e-small',
      });
    }
  }

  private renderBackgroundAndFeat(el: HTMLElement): void {
    const bgSel = el.createEl('select', { cls: 'a5e-select' });
    for (const bg of SRD_2014_BACKGROUNDS) {
      const o = bgSel.createEl('option', { value: bg.id, text: `${bg.name} (${bg.source})` });
      if (bg.id === this.draft.backgroundId) o.selected = true;
    }
    bgSel.onchange = () => {
      this.draft.backgroundId = bgSel.value;
      this.render();
    };
    if (this.draft.backgroundId === 'custom') {
      this.textInput(el, 'Custom Background Name', this.draft.customBgName ?? '', 'e.g. Haunted One', (v) => (this.draft.customBgName = v));
    }

    const race = SRD_2014_RACES.find((r) => r.id === this.draft.raceId);
    if (race?.grantsBonusFeat) {
      el.createEl('h4', { text: `${race.name} — Bonus Level 1 Feat` });
      const fSel = el.createEl('select', { cls: 'a5e-select' });
      fSel.createEl('option', { value: '', text: 'Select feat…' });
      for (const f of SRD_2014_FEATS) {
        const o = fSel.createEl('option', { value: f.id, text: f.name });
        if (this.draft.bonusFeat?.id === f.id) o.selected = true;
      }
      fSel.onchange = () => {
        this.draft.bonusFeat = SRD_2014_FEATS.find((f) => f.id === fSel.value);
      };
    }

    this.textInput(
      el,
      'Languages (comma-separated)',
      this.draft.languages.join(', '),
      'Common, Elvish',
      (v) => (this.draft.languages = v.split(',').map((s) => s.trim()).filter(Boolean))
    );
  }

  private renderReview(el: HTMLElement): void {
    const cls = SRD_2014_CLASSES.find((c) => c.id === this.draft.classId)!;
    const eqRow = el.createDiv({ cls: 'a5e-inline-controls' });
    const pBtn = eqRow.createEl('button', {
      text: 'Starting Equipment Pack',
      cls: this.draft.equipmentMode === 'pack' ? 'a5e-btn-sm mod-cta' : 'a5e-btn-sm',
    });
    pBtn.onclick = () => {
      this.draft.equipmentMode = 'pack';
      this.render();
    };
    const gBtn = eqRow.createEl('button', {
      text: `Starting Gold (${CLASS_STARTING_GOLD_DICE[cls.id] ?? '4d4×10 gp'})`,
      cls: this.draft.equipmentMode === 'gold' ? 'a5e-btn-sm mod-cta' : 'a5e-btn-sm',
    });
    gBtn.onclick = () => {
      this.draft.equipmentMode = 'gold';
      this.draft.startingGoldNote = `${(Math.floor(Math.random() * 4) + 1) * 30} gp`;
      this.render();
    };

    const preview = buildStartingPcSheet(this.draft);
    const box = el.createDiv({ cls: 'a5e-feature-card' });
    box.createDiv({ text: `${preview.name} — ${preview.species} ${cls.name} 1`, cls: 'a5e-bold' });
    box.createDiv({ text: `HP: ${preview.hp.max} · AC: ${preview.armorClass} · Speed: ${preview.speed} · Mode: ${preview.levelingMode}`, cls: 'a5e-small' });
    box.createDiv({
      text: `Weapons: ${(preview.weapons ?? []).map((w) => w.name).join(', ') || 'None (gold start)'}`,
      cls: 'a5e-small a5e-muted',
    });
  }

  private rollAllAbilities(): void {
    this.rolledResults = ABILITY_KEYS.map(() => roll4d6DropLowest());
    ABILITY_KEYS.forEach((k, i) => {
      this.draft.baseAbilities[k] = this.rolledResults[i].total;
    });
  }

  private textInput(container: HTMLElement, label: string, val: string, placeholder: string, onChange: (v: string) => void): void {
    const wrap = container.createDiv({ cls: 'a5e-field' });
    wrap.createDiv({ text: label, cls: 'a5e-label' });
    const inp = wrap.createEl('input', { type: 'text', value: val, placeholder, cls: 'a5e-input' });
    inp.onchange = () => onChange(inp.value);
  }

  private async finalize(): Promise<void> {
    const sheet = buildStartingPcSheet(this.draft);
    const cleanFolder = normalizePath(this.settings.pcFolder.trim() || 'PCs');
    const safeName = sheet.name.replace(/[\\/:*?"<>|]/g, '-') || 'New Hero';
    if (!this.app.vault.getAbstractFileByPath(cleanFolder)) {
      await this.app.vault.createFolder(cleanFolder);
    }
    let path = normalizePath(`${cleanFolder}/${safeName}.md`);
    let i = 2;
    while (this.app.vault.getAbstractFileByPath(path)) {
      path = normalizePath(`${cleanFolder}/${safeName} ${i}.md`);
      i++;
    }
    const file = await this.app.vault.create(path, `# ${sheet.name}\n\n`);
    await writePcNote(this.app, file, sheet);
    new Notice(`Created PC sheet: ${sheet.name}`);
    this.onCreated(file);
    this.close();
  }
}
