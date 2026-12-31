import { App, Modal, Notice } from 'obsidian';
import type { FeatureEntry, RestType } from '../types';

export class FeaturePickerModal extends Modal {
  private searchQuery = '';

  constructor(
    app: App,
    private readonly catalog: readonly FeatureEntry[],
    private readonly onPick: (feature: FeatureEntry) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('a5e-modal');
    contentEl.createEl('h2', { text: 'Add feat or custom feature' });

    const search = contentEl.createEl('input', {
      type: 'search',
      placeholder: 'Search SRD & Vault feats/features…',
      cls: 'a5e-input',
    });
    const listEl = contentEl.createDiv({ cls: 'a5e-picker-list' });
    search.oninput = () => {
      this.searchQuery = search.value.trim().toLowerCase();
      this.renderList(listEl);
    };
    this.renderList(listEl);

    // Quick inline custom entry creator
    contentEl.createEl('h3', { text: 'Create custom entry' });
    const form = contentEl.createDiv({ cls: 'a5e-form-grid' });
    const nameInput = form.createEl('input', { type: 'text', placeholder: 'Name (e.g. Lucky, Homebrew Boon)', cls: 'a5e-input' });
    const kindSelect = form.createEl('select', { cls: 'a5e-select' });
    for (const k of ['feat', 'subclass', 'racial', 'item', 'custom'] as const) {
      kindSelect.createEl('option', { value: k, text: k.charAt(0).toUpperCase() + k.slice(1) });
    }
    const usesInput = form.createEl('input', { type: 'number', placeholder: 'Max uses (0 = passive)', value: '0', cls: 'a5e-input' });
    usesInput.min = '0';
    const rechargeSelect = form.createEl('select', { cls: 'a5e-select' });
    for (const r of ['none', 'short', 'long', 'dawn'] as const) {
      rechargeSelect.createEl('option', { value: r, text: `Recharge: ${r}` });
    }
    const descInput = contentEl.createEl('textarea', { placeholder: 'Description / rules text…', cls: 'a5e-textarea' });
    const addBtn = contentEl.createEl('button', { text: 'Add custom entry', cls: 'mod-cta' });
    addBtn.onclick = () => {
      const name = nameInput.value.trim();
      if (!name) {
        new Notice('Enter a feature or feat name.');
        return;
      }
      const maxUses = Math.max(0, Number(usesInput.value) || 0);
      this.onPick({
        id: `custom:${Date.now()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name,
        kind: kindSelect.value as FeatureEntry['kind'],
        source: 'Custom',
        description: descInput.value.trim(),
        maxUses,
        used: 0,
        recharge: rechargeSelect.value as RestType,
      });
      new Notice(`Added ${name}`);
      this.close();
    };
  }

  private renderList(container: HTMLElement): void {
    container.empty();
    const matches = this.catalog.filter((f) => {
      if (!this.searchQuery) return true;
      return `${f.name} ${f.description} ${f.kind}`.toLowerCase().includes(this.searchQuery);
    });
    for (const feat of matches) {
      const row = container.createDiv({ cls: 'a5e-picker-row' });
      const info = row.createDiv({ cls: 'a5e-picker-info' });
      const titleLine = info.createDiv({ cls: 'a5e-picker-title' });
      titleLine.createSpan({ text: feat.name, cls: 'a5e-bold' });
      titleLine.createSpan({ text: feat.kind, cls: 'a5e-tag' });
      if (feat.source === 'Vault') titleLine.createSpan({ text: 'Vault', cls: 'a5e-tag a5e-tag-accent' });
      info.createDiv({ text: feat.description, cls: 'a5e-muted a5e-small' });
      const btn = row.createEl('button', { text: 'Add', cls: 'a5e-btn-sm mod-cta' });
      btn.onclick = () => {
        this.onPick({ ...feat, id: `${feat.id}:${Date.now()}`, used: 0 });
        new Notice(`Added ${feat.name}`);
      };
    }
  }
}
