import { App, Modal, Notice, normalizePath } from 'obsidian';
import { getSrdClass } from '../data/srdClasses';
import { buildSubclassVaultTemplate, getSubclassesForClass } from '../data/srdSubclasses';
import { loadAllClasses } from '../data/vaultLoader';
import { abilityModifier } from '../rules/abilities';
import { applyLevelUp, buildLevelUpChecklist } from '../rules/levelUp';
import type { PcSheetData, PluginSettings } from '../types';

export class LevelUpModal extends Modal {
  private selectedClassId: string;
  private subclassName = '';
  private hpMode: 'average' | 'roll' | 'manual' = 'average';
  private rolledHp = 0;
  private manualHp = 0;
  private readonly checkedItems = new Set<string>();

  constructor(
    app: App,
    private readonly sheet: PcSheetData,
    private readonly settings: PluginSettings,
    private readonly onApply: (updated: PcSheetData) => void
  ) {
    super(app);
    this.selectedClassId = sheet.classes[0]?.id ?? 'fighter';
    this.subclassName = sheet.classes[0]?.subclass ?? '';
  }

  onOpen(): void {
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('a5e-modal');

    const classOptions = loadAllClasses(this.app, this.settings);
    const chosen = classOptions.find((c) => c.id === this.selectedClassId) ?? classOptions[0];
    const existing = this.sheet.classes.find((c) => c.id === chosen.id);
    const newClassLevel = (existing?.level ?? 0) + 1;
    const conMod = abilityModifier(this.sheet.abilities.con);
    const avgGain = Math.max(1, Math.floor(chosen.hitDie / 2) + 1 + conMod);

    if (this.rolledHp === 0) this.rolledHp = avgGain;
    if (this.manualHp === 0) this.manualHp = avgGain;

    contentEl.createEl('h2', { text: `Level Up — ${this.sheet.name}` });
    contentEl.createEl('p', {
      cls: 'a5e-muted',
      text: `Choose a class to advance (existing or multiclass), review subclass & HP, and check off your level-up checklist.`,
    });

    // Class Picker
    const row = contentEl.createDiv({ cls: 'a5e-form-grid' });
    const clsWrap = row.createDiv({ cls: 'a5e-field' });
    clsWrap.createDiv({ text: 'Class to Level', cls: 'a5e-label' });
    const clsSelect = clsWrap.createEl('select', { cls: 'a5e-select' });
    for (const opt of classOptions) {
      const cur = this.sheet.classes.find((c) => c.id === opt.id);
      const label = cur ? `${opt.name} (${cur.level} → ${cur.level + 1})` : `${opt.name} (Multiclass → 1)`;
      const o = clsSelect.createEl('option', { value: opt.id, text: label });
      if (opt.id === chosen.id) o.selected = true;
    }
    clsSelect.onchange = () => {
      this.selectedClassId = clsSelect.value;
      const cur = this.sheet.classes.find((c) => c.id === this.selectedClassId);
      this.subclassName = cur?.subclass ?? '';
      this.rolledHp = 0;
      this.manualHp = 0;
      this.render();
    };

    // Subclass Picker
    const subWrap = row.createDiv({ cls: 'a5e-field' });
    const srdDef = getSrdClass(chosen.id);
    const subLabel = srdDef?.subclassLabel ?? 'Subclass';
    subWrap.createDiv({ text: `${subLabel} (Lv ${srdDef?.subclassLevel ?? 3}+)`, cls: 'a5e-label' });
    const subRow = subWrap.createDiv({ cls: 'a5e-inline-controls' });
    const subInput = subRow.createEl('input', {
      type: 'text',
      placeholder: 'Select or enter subclass…',
      value: this.subclassName,
      cls: 'a5e-input',
    });
    subInput.setAttr('list', 'a5e-subclass-list');
    const dl = subRow.createEl('datalist', { attr: { id: 'a5e-subclass-list' } });
    for (const sub of getSubclassesForClass(chosen.id)) {
      dl.createEl('option', { value: sub.name });
    }
    subInput.onchange = () => {
      this.subclassName = subInput.value.trim();
      this.render();
    };

    const createSubBtn = subRow.createEl('button', { text: 'New Note', cls: 'a5e-btn-sm', title: 'Generate custom subclass Markdown template in Vault' });
    createSubBtn.onclick = async () => {
      const name = this.subclassName || `Custom ${chosen.name} Subclass`;
      const folder = normalizePath('5e/Subclasses');
      if (!this.app.vault.getAbstractFileByPath(folder)) {
        await this.app.vault.createFolder(folder);
      }
      const path = normalizePath(`${folder}/${name}.md`);
      if (!this.app.vault.getAbstractFileByPath(path)) {
        await this.app.vault.create(path, buildSubclassVaultTemplate(chosen.name, name));
      }
      new Notice(`Subclass template ready at ${path}`);
    };

    // HP Gain Selector
    contentEl.createEl('h3', { text: `HP Gain (d${chosen.hitDie} + CON ${conMod >= 0 ? `+${conMod}` : conMod})` });
    const hpRow = contentEl.createDiv({ cls: 'a5e-inline-controls' });
    for (const mode of ['average', 'roll', 'manual'] as const) {
      const btn = hpRow.createEl('button', {
        text: mode === 'average' ? `Average (+${avgGain})` : mode === 'roll' ? 'Roll Die' : 'Manual',
        cls: this.hpMode === mode ? 'a5e-btn-sm mod-cta' : 'a5e-btn-sm',
      });
      btn.onclick = () => {
        this.hpMode = mode;
        if (mode === 'roll') {
          this.rolledHp = Math.max(1, Math.floor(Math.random() * chosen.hitDie) + 1 + conMod);
        }
        this.render();
      };
    }

    let computedGain = avgGain;
    if (this.hpMode === 'roll') {
      computedGain = this.rolledHp;
      hpRow.createSpan({ text: `Rolled: +${this.rolledHp} HP`, cls: 'a5e-bold' });
    } else if (this.hpMode === 'manual') {
      computedGain = Math.max(1, this.manualHp);
      const inp = hpRow.createEl('input', { type: 'number', value: String(this.manualHp), cls: 'a5e-input a5e-input-sm' });
      inp.min = '1';
      inp.onchange = () => {
        this.manualHp = Math.max(1, Number(inp.value) || 1);
      };
    }

    // Level-Up Checklist
    const checklist = buildLevelUpChecklist(this.sheet, chosen.id, chosen.name, newClassLevel, this.subclassName);
    contentEl.createEl('h3', { text: 'Level-Up Checklist' });
    const listEl = contentEl.createDiv({ cls: 'a5e-picker-list' });
    for (const item of checklist) {
      const r = listEl.createDiv({ cls: 'a5e-skill-row' });
      const cb = r.createEl('input', { type: 'checkbox' });
      cb.checked = this.checkedItems.has(item.id);
      cb.onchange = () => {
        if (cb.checked) this.checkedItems.add(item.id);
        else this.checkedItems.delete(item.id);
      };
      r.createSpan({ text: item.label, cls: 'a5e-small' });
      if (item.required) r.createSpan({ text: 'Required', cls: 'a5e-tag a5e-tag-accent' });
    }

    // Footer
    const footer = contentEl.createDiv({ cls: 'a5e-modal-footer' });
    const cancel = footer.createEl('button', { text: 'Cancel' });
    cancel.onclick = () => this.close();
    const confirm = footer.createEl('button', { text: `Apply Level Up (${chosen.name} ${newClassLevel})`, cls: 'mod-cta' });
    confirm.onclick = () => {
      const updated = applyLevelUp(this.sheet, {
        classId: chosen.id,
        className: chosen.name,
        hitDie: chosen.hitDie,
        hpGain: this.hpMode === 'manual' ? Math.max(1, this.manualHp) : computedGain,
        subclass: this.subclassName,
      });
      this.onApply(updated);
      new Notice(`${this.sheet.name} leveled up: ${chosen.name} ${newClassLevel}!`);
      this.close();
    };
  }
}
