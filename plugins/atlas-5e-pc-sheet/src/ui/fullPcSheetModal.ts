import { App, Modal, Notice, TFile } from 'obsidian';
import { loadAllClasses, loadAllFeatsAndFeatures, loadAllSpells } from '../data/vaultLoader';
import {
  abilityModifier,
  formatClassSummary,
  formatSigned,
  passivePerception,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  totalCharacterLevel,
} from '../rules/abilities';
import { syncClassFeatures } from '../rules/classFeatures';
import { applyDamage, applyHealing, setTempHp, syncHitDice, totalHitDiceCounts } from '../rules/hpAndRest';
import { resolveSpellcastingAbility, spellAttackBonus, spellSaveDc, syncSpellSlots } from '../rules/spellcasting';
import { writePcNote } from '../storage/pcNoteStore';
import {
  ABILITY_KEYS,
  ABILITY_LABELS,
  SKILLS_5E_2014,
  type PcSheetData,
  type PluginSettings,
  type ProficiencyLevel,
} from '../types';
import { FeaturePickerModal } from './featurePickerModal';
import { LevelUpModal } from './levelUpModal';
import { RestModal } from './restModal';
import { SpellPickerModal } from './spellPickerModal';

type TabId = 'overview' | 'spells' | 'features' | 'rest';

export class FullPcSheetModal extends Modal {
  private activeTab: TabId = 'overview';
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    app: App,
    private readonly file: TFile,
    private sheet: PcSheetData,
    private readonly settings: PluginSettings,
    private readonly onRoll: (formula: string, label: string) => void,
    private readonly onSaved: (sheet: PcSheetData) => void
  ) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.addClass('a5e-full-modal');
    this.render();
  }

  onClose(): void {
    if (this.saveTimer) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
      void writePcNote(this.app, this.file, this.sheet);
    }
  }

  private commit(next: PcSheetData, resync = false): void {
    let updated = next;
    if (resync) {
      updated = syncSpellSlots(syncHitDice(updated));
      if (this.settings.autoAddClassFeaturesOnLevelChange) {
        updated = syncClassFeatures(updated);
      }
    }
    this.sheet = updated;
    this.onSaved(updated);
    if (this.saveTimer) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void writePcNote(this.app, this.file, this.sheet);
    }, 150);
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    // Header
    const header = contentEl.createDiv({ cls: 'a5e-full-header' });
    const titleWrap = header.createDiv();
    titleWrap.createEl('h2', { text: this.sheet.name, cls: 'a5e-full-title' });
    titleWrap.createDiv({
      text: `${formatClassSummary(this.sheet.classes)} · Level ${totalCharacterLevel(this.sheet.classes)} · Prof ${formatSigned(proficiencyBonus(totalCharacterLevel(this.sheet.classes)))}`,
      cls: 'a5e-muted a5e-small',
    });

    const headerActions = header.createDiv({ cls: 'a5e-inline-controls' });
    const lvlBtn = headerActions.createEl('button', { text: 'Level up', cls: 'a5e-btn-sm mod-cta' });
    lvlBtn.onclick = () => new LevelUpModal(this.app, this.sheet, this.settings, (updated) => this.commit(updated, false)).open();
    const srBtn = headerActions.createEl('button', { text: 'Short rest', cls: 'a5e-btn-sm' });
    srBtn.onclick = () => new RestModal(this.app, 'short', this.sheet, (outcome) => this.commit(outcome.sheet)).open();
    const lrBtn = headerActions.createEl('button', { text: 'Long rest', cls: 'a5e-btn-sm mod-cta' });
    lrBtn.onclick = () => new RestModal(this.app, 'long', this.sheet, (outcome) => this.commit(outcome.sheet)).open();

    // Tabs
    const tabs = contentEl.createDiv({ cls: 'a5e-tabs' });
    const tabDefs: Array<{ id: TabId; label: string }> = [
      { id: 'overview', label: 'Overview' },
      { id: 'spells', label: `Spells (${this.sheet.spells.length})` },
      { id: 'features', label: `Features & Feats (${this.sheet.features.length})` },
      { id: 'rest', label: 'HP, Hit Dice & Rest' },
    ];
    for (const tab of tabDefs) {
      const btn = tabs.createEl('button', {
        text: tab.label,
        cls: tab.id === this.activeTab ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
      });
      btn.onclick = () => {
        this.activeTab = tab.id;
        this.render();
      };
    }

    const body = contentEl.createDiv({ cls: 'a5e-tab-body' });
    if (this.activeTab === 'overview') this.renderOverview(body);
    else if (this.activeTab === 'spells') this.renderSpells(body);
    else if (this.activeTab === 'features') this.renderFeatures(body);
    else this.renderRest(body);
  }

  private renderOverview(el: HTMLElement): void {
    // Identity grid
    const idGrid = el.createDiv({ cls: 'a5e-form-grid' });
    this.addTextField(idGrid, 'Character Name', this.sheet.name, (v) => this.commit({ ...this.sheet, name: v }));
    this.addTextField(idGrid, 'Player', this.sheet.player ?? '', (v) => this.commit({ ...this.sheet, player: v }));
    this.addTextField(idGrid, 'Species / Race', this.sheet.species ?? '', (v) => this.commit({ ...this.sheet, species: v }));
    this.addTextField(idGrid, 'Background', this.sheet.background ?? '', (v) => this.commit({ ...this.sheet, background: v }));
    const modeWrap = idGrid.createDiv({ cls: 'a5e-field' });
    modeWrap.createDiv({ text: 'Leveling mode', cls: 'a5e-label' });
    const modeSel = modeWrap.createEl('select', { cls: 'a5e-select' });
    for (const m of ['milestone', 'xp'] as const) {
      const o = modeSel.createEl('option', { value: m, text: m === 'xp' ? 'Experience Points (XP)' : 'Milestone' });
      if ((this.sheet.levelingMode ?? 'milestone') === m) o.selected = true;
    }
    modeSel.onchange = () => this.commit({ ...this.sheet, levelingMode: modeSel.value as 'milestone' | 'xp' });
    if ((this.sheet.levelingMode ?? 'milestone') === 'xp') {
      this.addNumStat(idGrid, 'Current XP', this.sheet.xp ?? 0, (v) => this.commit({ ...this.sheet, xp: Math.max(0, v) }));
    }

    // Combat stats row
    el.createEl('h3', { text: 'Combat' });
    const combat = el.createDiv({ cls: 'a5e-stat-strip' });
    this.addNumStat(combat, 'AC', this.sheet.armorClass, (v) => this.commit({ ...this.sheet, armorClass: v }));
    this.addNumStat(combat, 'Init Bonus', this.sheet.initiativeBonus, (v) => this.commit({ ...this.sheet, initiativeBonus: v }));
    this.addTextField(combat, 'Speed', this.sheet.speed, (v) => this.commit({ ...this.sheet, speed: v }));
    const passEl = combat.createDiv({ cls: 'a5e-stat-box' });
    passEl.createDiv({ text: 'Passive perc', cls: 'a5e-label' });
    passEl.createDiv({ text: String(passivePerception(this.sheet)), cls: 'a5e-stat-val' });

    // Classes & Multiclassing
    el.createEl('h3', { text: 'Classes & multiclassing' });
    const classOptions = loadAllClasses(this.app, this.settings);
    const classList = el.createDiv({ cls: 'a5e-class-list' });
    this.sheet.classes.forEach((cls, idx) => {
      const row = classList.createDiv({ cls: 'a5e-class-row' });
      const select = row.createEl('select', { cls: 'a5e-select' });
      for (const opt of classOptions) {
        const option = select.createEl('option', { value: opt.id, text: `${opt.name} (d${opt.hitDie})` });
        if (opt.id === cls.id) option.selected = true;
      }
      select.onchange = () => {
        const picked = classOptions.find((o) => o.id === select.value);
        if (!picked) return;
        const nextClasses = [...this.sheet.classes];
        nextClasses[idx] = { ...cls, id: picked.id, name: picked.name, hitDie: picked.hitDie, casterKind: picked.casterKind };
        this.commit({ ...this.sheet, classes: nextClasses }, true);
      };

      const subInput = row.createEl('input', { type: 'text', placeholder: 'Subclass', value: cls.subclass ?? '', cls: 'a5e-input' });
      subInput.onchange = () => {
        const nextClasses = [...this.sheet.classes];
        nextClasses[idx] = { ...cls, subclass: subInput.value.trim() };
        this.commit({ ...this.sheet, classes: nextClasses }, true);
      };

      const lvlInput = row.createEl('input', { type: 'number', value: String(cls.level), cls: 'a5e-input a5e-input-sm' });
      lvlInput.min = '1';
      lvlInput.max = '20';
      lvlInput.onchange = () => {
        const nextClasses = [...this.sheet.classes];
        nextClasses[idx] = { ...cls, level: Math.max(1, Math.min(20, Number(lvlInput.value) || 1)) };
        this.commit({ ...this.sheet, classes: nextClasses }, true);
      };

      if (this.sheet.classes.length > 1) {
        const del = row.createEl('button', { text: '×', cls: 'a5e-btn-sm' });
        del.onclick = () => {
          const nextClasses = this.sheet.classes.filter((_, i) => i !== idx);
          this.commit({ ...this.sheet, classes: nextClasses }, true);
        };
      }
    });

    const addClassBtn = el.createEl('button', { text: '+ Add multiclass', cls: 'a5e-btn-sm' });
    addClassBtn.onclick = () => {
      const nextClasses = [...this.sheet.classes, { id: 'rogue', name: 'Rogue', subclass: '', level: 1, hitDie: 8 as const }];
      this.commit({ ...this.sheet, classes: nextClasses }, true);
    };

    // Ability Scores & Saving Throws
    el.createEl('h3', { text: 'Abilities & saving throws' });
    const abGrid = el.createDiv({ cls: 'a5e-ability-grid' });
    for (const key of ABILITY_KEYS) {
      const score = this.sheet.abilities[key];
      const mod = abilityModifier(score);
      const saveBonus = savingThrowBonus(this.sheet, key);
      const card = abGrid.createDiv({ cls: 'a5e-ability-card' });
      card.createDiv({ text: ABILITY_LABELS[key], cls: 'a5e-label' });
      const scoreInput = card.createEl('input', { type: 'number', value: String(score), cls: 'a5e-ability-input' });
      scoreInput.min = '1';
      scoreInput.max = '30';
      scoreInput.onchange = () => {
        const nextVal = Math.max(1, Math.min(30, Number(scoreInput.value) || 10));
        this.commit({ ...this.sheet, abilities: { ...this.sheet.abilities, [key]: nextVal } }, true);
      };

      const checkBtn = card.createEl('button', { text: `Check ${formatSigned(mod)}`, cls: 'a5e-roll-chip' });
      checkBtn.onclick = () => this.onRoll(`1d20${formatSigned(mod)}`, `${ABILITY_LABELS[key]} Check`);

      const saveRow = card.createDiv({ cls: 'a5e-save-row' });
      const cb = saveRow.createEl('input', { type: 'checkbox' });
      cb.checked = this.sheet.savingThrows[key];
      cb.onchange = () => this.commit({ ...this.sheet, savingThrows: { ...this.sheet.savingThrows, [key]: cb.checked } });
      const saveBtn = saveRow.createEl('button', { text: `Save ${formatSigned(saveBonus)}`, cls: 'a5e-roll-chip' });
      saveBtn.onclick = () => this.onRoll(`1d20${formatSigned(saveBonus)}`, `${ABILITY_LABELS[key]} Save`);
    }

    // Skills
    el.createEl('h3', { text: 'Skills' });
    const skillsGrid = el.createDiv({ cls: 'a5e-skills-grid' });
    for (const sk of SKILLS_5E_2014) {
      const level: ProficiencyLevel = this.sheet.skills[sk.key] ?? 0;
      const bonus = skillBonus(this.sheet, sk);
      const row = skillsGrid.createDiv({ cls: 'a5e-skill-row' });
      const profBtn = row.createEl('button', {
        text: level === 2 ? '◆' : level === 1 ? '●' : '○',
        cls: 'a5e-pip-btn',
        title: level === 2 ? 'Expertise' : level === 1 ? 'Proficient' : 'None',
      });
      profBtn.onclick = () => {
        const nextLevel = ((level + 1) % 3) as ProficiencyLevel;
        this.commit({ ...this.sheet, skills: { ...this.sheet.skills, [sk.key]: nextLevel } });
      };
      row.createSpan({ text: `${sk.label} `, cls: 'a5e-small' });
      row.createSpan({ text: `(${ABILITY_LABELS[sk.ability]})`, cls: 'a5e-muted a5e-small' });
      const rollBtn = row.createEl('button', { text: formatSigned(bonus), cls: 'a5e-roll-chip' });
      rollBtn.onclick = () => this.onRoll(`1d20${formatSigned(bonus)}`, sk.label);
    }
  }

  private renderSpells(el: HTMLElement): void {
    const atk = spellAttackBonus(this.sheet);
    const dc = spellSaveDc(this.sheet);
    const castAb = resolveSpellcastingAbility(this.sheet);

    const bar = el.createDiv({ cls: 'a5e-spell-header' });
    const stats = bar.createDiv({ cls: 'a5e-inline-controls' });
    stats.createSpan({ text: `Ability: ${castAb ? ABILITY_LABELS[castAb] : '—'}`, cls: 'a5e-tag' });
    stats.createSpan({ text: `Save DC: ${dc ?? '—'}`, cls: 'a5e-tag' });
    const atkBtn = stats.createEl('button', { text: `Spell Atk: ${atk !== null ? formatSigned(atk) : '—'}`, cls: 'a5e-roll-chip' });
    if (atk !== null) atkBtn.onclick = () => this.onRoll(`1d20${formatSigned(atk)}`, 'Spell Attack');

    const addBtn = bar.createEl('button', { text: '+ Add spell', cls: 'mod-cta a5e-btn-sm' });
    addBtn.onclick = async () => {
      const catalog = await loadAllSpells(this.app, this.settings);
      const existing = new Set(this.sheet.spells.map((s) => s.id));
      const pcClasses = this.sheet.classes.map((c) => c.id.toLowerCase());
      new SpellPickerModal(this.app, catalog, existing, pcClasses, (spell) => {
        this.commit({ ...this.sheet, spells: [...this.sheet.spells, spell] });
      }).open();
    };

    // Spell Slot Trackers
    const slotLevels = Object.keys(this.sheet.spellSlots).sort((a, b) => Number(a) - Number(b));
    if (slotLevels.length > 0 || this.sheet.pactSlots.max > 0) {
      el.createEl('h3', { text: 'Spell slots' });
      const slotGrid = el.createDiv({ cls: 'a5e-slot-grid' });
      for (const lvl of slotLevels) {
        const tracker = this.sheet.spellSlots[lvl];
        this.renderSlotRow(slotGrid, `Level ${lvl}`, tracker.max, tracker.used, (nextUsed) => {
          this.commit({
            ...this.sheet,
            spellSlots: { ...this.sheet.spellSlots, [lvl]: { ...tracker, used: nextUsed } },
          });
        });
      }
      if (this.sheet.pactSlots.max > 0) {
        this.renderSlotRow(
          slotGrid,
          `Pact (Lvl ${this.sheet.pactSlots.slotLevel}, SR)`,
          this.sheet.pactSlots.max,
          this.sheet.pactSlots.used,
          (nextUsed) => this.commit({ ...this.sheet, pactSlots: { ...this.sheet.pactSlots, used: nextUsed } })
        );
      }
    }

    // Spell list grouped by level
    const byLevel = new Map<number, typeof this.sheet.spells>();
    for (const s of this.sheet.spells) {
      const arr = byLevel.get(s.level) ?? [];
      arr.push(s);
      byLevel.set(s.level, arr);
    }

    if (byLevel.size === 0) {
      el.createEl('p', { cls: 'a5e-muted', text: 'No spells added yet. Click "+ add spell" to pick from SRD 5.1 or your vault homebrew folder.' });
      return;
    }

    for (const lvl of [...byLevel.keys()].sort((a, b) => a - b)) {
      el.createEl('h4', { text: lvl === 0 ? 'Cantrips' : `Level ${lvl}` });
      for (const spell of byLevel.get(lvl)!) {
        const row = el.createDiv({ cls: 'a5e-spell-row' });
        const left = row.createDiv({ cls: 'a5e-picker-info' });
        const title = left.createDiv({ cls: 'a5e-picker-title' });

        if (lvl > 0) {
          const prep = title.createEl('input', { type: 'checkbox' });
          prep.checked = spell.prepared;
          prep.title = 'Prepared';
          prep.onchange = () => {
            const spells = this.sheet.spells.map((s) => (s.id === spell.id ? { ...s, prepared: prep.checked } : s));
            this.commit({ ...this.sheet, spells });
          };
        }
        title.createSpan({ text: spell.name, cls: 'a5e-bold' });
        if (spell.concentration) title.createSpan({ text: 'C', cls: 'a5e-tag' });
        if (spell.ritual) title.createSpan({ text: 'R', cls: 'a5e-tag' });
        if (spell.damage) title.createSpan({ text: spell.damage, cls: 'a5e-tag' });
        left.createDiv({ text: `${spell.castingTime} · ${spell.range} · ${spell.duration}`, cls: 'a5e-muted a5e-small' });

        const actions = row.createDiv({ cls: 'a5e-inline-controls' });
        if (lvl > 0) {
          const castBtn = actions.createEl('button', { text: 'Cast', cls: 'a5e-btn-sm' });
          castBtn.onclick = () => this.castSpell(lvl, spell.name);
        }
        const rmBtn = actions.createEl('button', { text: '×', cls: 'a5e-btn-sm' });
        rmBtn.onclick = () => {
          this.commit({ ...this.sheet, spells: this.sheet.spells.filter((s) => s.id !== spell.id) });
        };
      }
    }
  }

  private castSpell(level: number, spellName: string): void {
    const tracker = this.sheet.spellSlots[String(level)];
    if (tracker && tracker.used < tracker.max) {
      this.commit({
        ...this.sheet,
        spellSlots: { ...this.sheet.spellSlots, [String(level)]: { ...tracker, used: tracker.used + 1 } },
      });
      new Notice(`Cast ${spellName} (spent level ${level} slot).`);
      return;
    }
    if (this.sheet.pactSlots.max > 0 && this.sheet.pactSlots.slotLevel >= level && this.sheet.pactSlots.used < this.sheet.pactSlots.max) {
      this.commit({
        ...this.sheet,
        pactSlots: { ...this.sheet.pactSlots, used: this.sheet.pactSlots.used + 1 },
      });
      new Notice(`Cast ${spellName} (spent Pact Magic slot).`);
      return;
    }
    new Notice(`No available level ${level} spell or Pact slot for ${spellName}.`);
  }

  private renderSlotRow(
    container: HTMLElement,
    label: string,
    max: number,
    used: number,
    onChange: (nextUsed: number) => void
  ): void {
    const row = container.createDiv({ cls: 'a5e-slot-row' });
    row.createSpan({ text: label, cls: 'a5e-small a5e-bold' });
    const pips = row.createDiv({ cls: 'a5e-pips' });
    const remaining = Math.max(0, max - used);
    for (let i = 0; i < max; i++) {
      const filled = i < remaining;
      const pip = pips.createEl('button', { cls: filled ? 'a5e-slot-pip a5e-slot-full' : 'a5e-slot-pip', title: filled ? 'Spend slot' : 'Restore slot' });
      pip.onclick = () => onChange(filled ? used + 1 : Math.max(0, used - 1));
    }
    row.createSpan({ text: `${remaining}/${max}`, cls: 'a5e-muted a5e-small' });
  }

  private renderFeatures(el: HTMLElement): void {
    const bar = el.createDiv({ cls: 'a5e-spell-header' });
    const syncBtn = bar.createEl('button', { text: 'Sync class features', cls: 'a5e-btn-sm' });
    syncBtn.onclick = () => {
      this.commit(syncClassFeatures(this.sheet));
      new Notice('Synced SRD 5.1 class features.');
    };
    const addBtn = bar.createEl('button', { text: '+ Add feat / feature', cls: 'mod-cta a5e-btn-sm' });
    addBtn.onclick = async () => {
      const catalog = await loadAllFeatsAndFeatures(this.app, this.settings);
      new FeaturePickerModal(this.app, catalog, (feat) => {
        this.commit({ ...this.sheet, features: [...this.sheet.features, feat] });
      }).open();
    };

    if (this.sheet.features.length === 0) {
      el.createEl('p', { cls: 'a5e-muted', text: 'No features or feats yet.' });
      return;
    }

    for (const feat of this.sheet.features) {
      const card = el.createDiv({ cls: 'a5e-feature-card' });
      const top = card.createDiv({ cls: 'a5e-feature-top' });
      const titleWrap = top.createDiv({ cls: 'a5e-picker-title' });
      titleWrap.createSpan({ text: feat.name, cls: 'a5e-bold' });
      titleWrap.createSpan({ text: feat.source, cls: 'a5e-tag' });
      if (feat.recharge !== 'none') titleWrap.createSpan({ text: feat.recharge, cls: 'a5e-tag a5e-tag-accent' });

      const right = top.createDiv({ cls: 'a5e-inline-controls' });
      if (feat.maxUses > 0) {
        const remaining = Math.max(0, feat.maxUses - feat.used);
        const minus = right.createEl('button', { text: '−', cls: 'a5e-btn-sm' });
        minus.onclick = () => this.updateFeatureUsed(feat.id, Math.min(feat.maxUses, feat.used + 1));
        right.createSpan({ text: `${remaining}/${feat.maxUses}`, cls: 'a5e-count-pill' });
        const plus = right.createEl('button', { text: '+', cls: 'a5e-btn-sm' });
        plus.onclick = () => this.updateFeatureUsed(feat.id, Math.max(0, feat.used - 1));
      }
      const del = right.createEl('button', { text: '×', cls: 'a5e-btn-sm' });
      del.onclick = () => this.commit({ ...this.sheet, features: this.sheet.features.filter((f) => f.id !== feat.id) });

      if (feat.description) card.createDiv({ text: feat.description, cls: 'a5e-muted a5e-small' });
    }
  }

  private updateFeatureUsed(id: string, used: number): void {
    const features = this.sheet.features.map((f) => (f.id === id ? { ...f, used } : f));
    this.commit({ ...this.sheet, features });
  }

  private renderRest(el: HTMLElement): void {
    const hpWrap = el.createDiv({ cls: 'a5e-stat-strip' });
    this.addNumStat(hpWrap, 'Current HP', this.sheet.hp.current, (v) =>
      this.commit({ ...this.sheet, hp: { ...this.sheet.hp, current: Math.max(0, Math.min(this.sheet.hp.max, v)) } })
    );
    this.addNumStat(hpWrap, 'Max HP', this.sheet.hp.max, (v) =>
      this.commit({ ...this.sheet, hp: { ...this.sheet.hp, max: Math.max(1, v), current: Math.min(this.sheet.hp.current, Math.max(1, v)) } })
    );
    this.addNumStat(hpWrap, 'Temp HP', this.sheet.hp.temp, (v) => this.commit(setTempHp(this.sheet, v)));

    const quick = el.createDiv({ cls: 'a5e-inline-controls' });
    const amtInput = quick.createEl('input', { type: 'number', value: '5', cls: 'a5e-input a5e-input-sm' });
    amtInput.min = '1';
    const dmgBtn = quick.createEl('button', { text: 'Damage', cls: 'a5e-btn-sm' });
    dmgBtn.onclick = () => this.commit(applyDamage(this.sheet, Number(amtInput.value) || 0));
    const healBtn = quick.createEl('button', { text: 'Heal', cls: 'a5e-btn-sm mod-cta' });
    healBtn.onclick = () => this.commit(applyHealing(this.sheet, Number(amtInput.value) || 0));

    // Hit Dice
    const hdCounts = totalHitDiceCounts(this.sheet);
    el.createEl('h3', { text: `Hit Dice (${hdCounts.available}/${hdCounts.total} available)` });
    for (const [key, pool] of Object.entries(this.sheet.hitDice)) {
      const row = el.createDiv({ cls: 'a5e-rest-row' });
      row.createSpan({ text: `${pool.total}d${pool.die}`, cls: 'a5e-bold' });
      const ctrls = row.createDiv({ cls: 'a5e-inline-controls' });
      const spend = ctrls.createEl('button', { text: 'Spend', cls: 'a5e-btn-sm' });
      spend.onclick = () =>
        this.commit({
          ...this.sheet,
          hitDice: { ...this.sheet.hitDice, [key]: { ...pool, spent: Math.min(pool.total, pool.spent + 1) } },
        });
      ctrls.createSpan({ text: `${pool.total - pool.spent}/${pool.total}`, cls: 'a5e-count-pill' });
      const rec = ctrls.createEl('button', { text: 'Recover', cls: 'a5e-btn-sm' });
      rec.onclick = () =>
        this.commit({
          ...this.sheet,
          hitDice: { ...this.sheet.hitDice, [key]: { ...pool, spent: Math.max(0, pool.spent - 1) } },
        });
    }

    // Death Saves
    el.createEl('h3', { text: 'Death saves' });
    const ds = el.createDiv({ cls: 'a5e-slot-grid' });
    this.renderSlotRow(ds, 'Successes', 3, 3 - this.sheet.deathSaves.successes, (used) =>
      this.commit({ ...this.sheet, deathSaves: { ...this.sheet.deathSaves, successes: Math.max(0, Math.min(3, 3 - used)) } })
    );
    this.renderSlotRow(ds, 'Failures', 3, 3 - this.sheet.deathSaves.failures, (used) =>
      this.commit({ ...this.sheet, deathSaves: { ...this.sheet.deathSaves, failures: Math.max(0, Math.min(3, 3 - used)) } })
    );
  }

  private addTextField(container: HTMLElement, label: string, value: string, onChange: (val: string) => void): void {
    const wrap = container.createDiv({ cls: 'a5e-field' });
    wrap.createDiv({ text: label, cls: 'a5e-label' });
    const input = wrap.createEl('input', { type: 'text', value, cls: 'a5e-input' });
    input.onchange = () => onChange(input.value);
  }

  private addNumStat(container: HTMLElement, label: string, value: number, onChange: (val: number) => void): void {
    const box = container.createDiv({ cls: 'a5e-stat-box' });
    box.createDiv({ text: label, cls: 'a5e-label' });
    const input = box.createEl('input', { type: 'number', value: String(value), cls: 'a5e-stat-input' });
    input.onchange = () => onChange(Number(input.value) || 0);
  }
}
