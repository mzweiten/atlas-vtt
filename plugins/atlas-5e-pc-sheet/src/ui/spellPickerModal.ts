import { App, Modal, Notice } from 'obsidian';
import type { SpellEntry } from '../types';

export class SpellPickerModal extends Modal {
  private searchQuery = '';
  private levelFilter: number | 'all' = 'all';
  private classFilter = '';

  constructor(
    app: App,
    private readonly catalog: readonly SpellEntry[],
    private readonly existingIds: ReadonlySet<string>,
    private readonly pcClasses: readonly string[],
    private readonly onPick: (spell: SpellEntry) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('a5e-modal');
    contentEl.createEl('h2', { text: 'Add Spell (SRD 5.1 & Vault)' });

    const controls = contentEl.createDiv({ cls: 'a5e-filter-bar' });
    const search = controls.createEl('input', {
      type: 'search',
      placeholder: 'Search spells by name or school…',
      cls: 'a5e-input',
    });
    search.oninput = () => {
      this.searchQuery = search.value.trim().toLowerCase();
      this.renderList(listEl);
    };

    const lvlSelect = controls.createEl('select', { cls: 'a5e-select' });
    lvlSelect.createEl('option', { value: 'all', text: 'All Levels' });
    for (let i = 0; i <= 9; i++) {
      lvlSelect.createEl('option', { value: String(i), text: i === 0 ? 'Cantrip' : `Level ${i}` });
    }
    lvlSelect.onchange = () => {
      this.levelFilter = lvlSelect.value === 'all' ? 'all' : Number(lvlSelect.value);
      this.renderList(listEl);
    };

    const clsSelect = controls.createEl('select', { cls: 'a5e-select' });
    clsSelect.createEl('option', { value: '', text: 'All Classes' });
    const allClassNames = [...new Set([...this.pcClasses, 'bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'])];
    for (const c of allClassNames) {
      clsSelect.createEl('option', { value: c, text: c.charAt(0).toUpperCase() + c.slice(1) });
    }
    clsSelect.onchange = () => {
      this.classFilter = clsSelect.value;
      this.renderList(listEl);
    };

    const listEl = contentEl.createDiv({ cls: 'a5e-picker-list' });
    this.renderList(listEl);
  }

  private renderList(container: HTMLElement): void {
    container.empty();
    const matches = this.catalog.filter((spell) => {
      if (this.levelFilter !== 'all' && spell.level !== this.levelFilter) return false;
      if (this.classFilter && !spell.classes.includes(this.classFilter)) return false;
      if (this.searchQuery) {
        const hay = `${spell.name} ${spell.school} ${spell.description}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });

    if (matches.length === 0) {
      container.createEl('p', { cls: 'a5e-muted', text: 'No matching spells found. Drop markdown spell notes in your configured homebrew folder to add more.' });
      return;
    }

    for (const spell of matches) {
      const row = container.createDiv({ cls: 'a5e-picker-row' });
      const info = row.createDiv({ cls: 'a5e-picker-info' });
      const titleLine = info.createDiv({ cls: 'a5e-picker-title' });
      titleLine.createSpan({ text: spell.name, cls: 'a5e-bold' });
      const lvlLabel = spell.level === 0 ? 'Cantrip' : `Lvl ${spell.level}`;
      titleLine.createSpan({ text: `${lvlLabel} · ${spell.school}`, cls: 'a5e-tag' });
      if (spell.source === 'Vault') titleLine.createSpan({ text: 'Vault', cls: 'a5e-tag a5e-tag-accent' });
      if (spell.concentration) titleLine.createSpan({ text: 'C', cls: 'a5e-tag' });
      if (spell.ritual) titleLine.createSpan({ text: 'R', cls: 'a5e-tag' });
      info.createDiv({ text: spell.description, cls: 'a5e-muted a5e-small' });

      const already = this.existingIds.has(spell.id);
      const btn = row.createEl('button', { text: already ? 'Added' : 'Add', cls: already ? 'a5e-btn-sm' : 'a5e-btn-sm mod-cta' });
      btn.disabled = already;
      btn.onclick = () => {
        this.onPick({ ...spell });
        btn.setText('Added');
        btn.disabled = true;
        new Notice(`Added spell: ${spell.name}`);
      };
    }
  }
}
