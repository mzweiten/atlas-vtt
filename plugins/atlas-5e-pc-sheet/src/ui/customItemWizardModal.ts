import { App, Modal, Notice, TFile } from 'obsidian';
import {
  SRD_2014_ITEMS,
  type ItemCategory,
  type ItemEntry,
  type ItemRarity,
} from '../data/srdItems';
import {
  cloneItemAsTemplate,
  DEFAULT_ITEMS_FOLDER,
  itemToFeatureEntry,
  itemToWeaponAttack,
  loadVaultItems,
  saveVaultItem,
} from '../storage/itemVaultStore';
import { listPcNotes, readPcNote, writePcNote } from '../storage/pcNoteStore';
import { ABILITY_KEYS, type AbilityKey, type PluginSettings, type RestType } from '../types';

const ITEM_CATEGORIES: readonly ItemCategory[] = [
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

const ITEM_RARITIES: readonly ItemRarity[] = [
  'common',
  'uncommon',
  'rare',
  'very rare',
  'legendary',
  'artifact',
  'varies',
];

const RECHARGE_OPTIONS: readonly RestType[] = ['none', 'dawn', 'short', 'long'];

export class CustomItemWizardModal extends Modal {
  private step: 0 | 1 | 2 = 0;
  private templates: ItemEntry[] = [];
  private searchQuery = '';
  private categoryFilter: 'all' | ItemCategory = 'all';
  private templateName: string | undefined;
  private draft: ItemEntry;
  private saveToVault = true;
  private selectedPcPath = '';
  private readonly itemsFolder: string;

  constructor(
    app: App,
    private readonly settings: PluginSettings,
    private readonly onCreated?: (file: TFile | null, item: ItemEntry) => void
  ) {
    super(app);
    this.itemsFolder =
      (settings as PluginSettings & { homebrewItemsFolder?: string }).homebrewItemsFolder ||
      DEFAULT_ITEMS_FOLDER;
    this.draft = {
      id: 'custom-item',
      name: 'Custom Item',
      category: 'magic-item',
      rarity: 'uncommon',
      requiresAttunement: false,
      description: '',
      source: 'Vault',
    };
  }

  async onOpen(): Promise<void> {
    this.modalEl.addClass('a5e-modal');
    const vaultItems = await loadVaultItems(this.app, this.itemsFolder);
    this.templates = [...vaultItems, ...SRD_2014_ITEMS];
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('h2', { text: 'Custom Item Wizard' });
    const steps = ['1. Pick Template', '2. Customize Item', '3. Save & Equip'];
    const bar = contentEl.createDiv({ cls: 'a5e-tabs' });
    steps.forEach((label, idx) => {
      const btn = bar.createEl('button', {
        text: label,
        cls: this.step === idx ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
      });
      btn.onclick = () => {
        this.step = idx as 0 | 1 | 2;
        this.render();
      };
    });

    const body = contentEl.createDiv({ cls: 'a5e-section' });
    if (this.step === 0) this.renderStepTemplate(body);
    else if (this.step === 1) this.renderStepCustomize(body);
    else this.renderStepSave(body);

    const footer = contentEl.createDiv({ cls: 'a5e-inline-controls' });
    footer.style.marginTop = '16px';
    footer.style.justifyContent = 'space-between';

    const back = footer.createEl('button', { text: '← Back', cls: 'a5e-btn-sm' });
    back.disabled = this.step === 0;
    back.onclick = () => {
      if (this.step > 0) {
        this.step = (this.step - 1) as 0 | 1 | 2;
        this.render();
      }
    };

    if (this.step < 2) {
      const next = footer.createEl('button', { text: 'Next →', cls: 'mod-cta a5e-btn-sm' });
      next.onclick = () => {
        this.step = (this.step + 1) as 0 | 1 | 2;
        this.render();
      };
    } else {
      const createBtn = footer.createEl('button', { text: 'Create Item', cls: 'mod-cta' });
      createBtn.onclick = () => void this.handleCreate();
    }
  }

  private renderStepTemplate(container: HTMLElement): void {
    container.createEl('p', {
      cls: 'a5e-muted a5e-small',
      text: `Pick any SRD 5.1 item or custom Vault template (${this.itemsFolder}) to clone and customize, or start blank.`,
    });

    const filters = container.createDiv({ cls: 'a5e-inline-controls' });
    const search = filters.createEl('input', {
      type: 'text',
      placeholder: 'Search templates...',
      value: this.searchQuery,
      cls: 'a5e-input',
    });
    search.style.flex = '1';
    search.oninput = () => {
      this.searchQuery = search.value;
      renderList();
    };

    const catSelect = filters.createEl('select', { cls: 'a5e-select' });
    catSelect.createEl('option', { value: 'all', text: 'All Categories' });
    for (const c of ITEM_CATEGORIES) {
      const opt = catSelect.createEl('option', { value: c, text: c });
      if (this.categoryFilter === c) opt.selected = true;
    }
    catSelect.onchange = () => {
      this.categoryFilter = catSelect.value as 'all' | ItemCategory;
      renderList();
    };

    const blankBtn = filters.createEl('button', { text: 'Start Blank', cls: 'a5e-btn-sm' });
    blankBtn.onclick = () => {
      this.templateName = undefined;
      this.draft = {
        id: 'custom-item',
        name: 'New Custom Item',
        category: 'magic-item',
        rarity: 'uncommon',
        requiresAttunement: false,
        description: '',
        source: 'Vault',
      };
      this.step = 1;
      this.render();
    };

    const listEl = container.createDiv({ cls: 'a5e-section' });
    listEl.style.maxHeight = '320px';
    listEl.style.overflowY = 'auto';

    const renderList = () => {
      listEl.empty();
      const q = this.searchQuery.trim().toLowerCase();
      const filtered = this.templates.filter((t) => {
        if (this.categoryFilter !== 'all' && t.category !== this.categoryFilter) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      });

      if (filtered.length === 0) {
        listEl.createDiv({ cls: 'a5e-muted a5e-small', text: 'No matching item templates found.' });
        return;
      }

      for (const tpl of filtered.slice(0, 120)) {
        const row = listEl.createDiv({ cls: 'a5e-mini-row' });
        row.style.cursor = 'pointer';
        row.style.padding = '6px 4px';
        const info = row.createDiv();
        info.createSpan({ text: tpl.name, cls: 'a5e-bold' });
        info.createSpan({
          text: `  (${tpl.category} · ${tpl.rarity}${tpl.source === 'Vault' ? ' · Vault' : ''})`,
          cls: 'a5e-muted a5e-small',
        });

        const useBtn = row.createEl('button', { text: 'Use Template', cls: 'a5e-btn-sm' });
        useBtn.onclick = () => {
          this.templateName = tpl.name;
          this.draft = cloneItemAsTemplate(tpl);
          this.step = 1;
          this.render();
        };
      }
    };

    renderList();
  }

  private renderStepCustomize(container: HTMLElement): void {
    if (this.templateName) {
      container.createDiv({
        cls: 'a5e-tag a5e-tag-accent',
        text: `Based on template: ${this.templateName}`,
      });
    }

    const addField = (label: string, build: (wrap: HTMLElement) => void) => {
      const row = container.createDiv({ cls: 'a5e-field-row' });
      row.style.marginTop = '8px';
      row.createDiv({ text: label, cls: 'a5e-label' });
      build(row);
    };

    addField('Item Name', (row) => {
      const input = row.createEl('input', { type: 'text', value: this.draft.name, cls: 'a5e-input' });
      input.style.width = '100%';
      input.oninput = () => (this.draft.name = input.value);
    });

    const catRarityRow = container.createDiv({ cls: 'a5e-inline-controls' });
    catRarityRow.style.marginTop = '8px';

    const catWrap = catRarityRow.createDiv();
    catWrap.createDiv({ text: 'Category', cls: 'a5e-label' });
    const catSelect = catWrap.createEl('select', { cls: 'a5e-select' });
    for (const c of ITEM_CATEGORIES) {
      const opt = catSelect.createEl('option', { value: c, text: c });
      if (this.draft.category === c) opt.selected = true;
    }
    catSelect.onchange = () => {
      this.draft.category = catSelect.value as ItemCategory;
      this.render();
    };

    const rarityWrap = catRarityRow.createDiv();
    rarityWrap.createDiv({ text: 'Rarity', cls: 'a5e-label' });
    const rarSelect = rarityWrap.createEl('select', { cls: 'a5e-select' });
    for (const r of ITEM_RARITIES) {
      const opt = rarSelect.createEl('option', { value: r, text: r });
      if (this.draft.rarity === r) opt.selected = true;
    }
    rarSelect.onchange = () => (this.draft.rarity = rarSelect.value as ItemRarity);

    const bonusWrap = catRarityRow.createDiv();
    bonusWrap.createDiv({ text: 'Magic Bonus', cls: 'a5e-label' });
    const bonusInput = bonusWrap.createEl('input', {
      type: 'number',
      value: String(this.draft.magicBonus ?? 0),
      cls: 'a5e-input a5e-input-xs',
    });
    bonusInput.onchange = () => (this.draft.magicBonus = Number(bonusInput.value) || 0);

    const econRow = container.createDiv({ cls: 'a5e-inline-controls' });
    econRow.style.marginTop = '8px';

    const costWrap = econRow.createDiv();
    costWrap.createDiv({ text: 'Cost', cls: 'a5e-label' });
    const costInput = costWrap.createEl('input', {
      type: 'text',
      value: this.draft.cost ?? '',
      placeholder: 'e.g. 500 gp',
      cls: 'a5e-input',
    });
    costInput.oninput = () => (this.draft.cost = costInput.value.trim() || undefined);

    const wtWrap = econRow.createDiv();
    wtWrap.createDiv({ text: 'Weight (lb)', cls: 'a5e-label' });
    const wtInput = wtWrap.createEl('input', {
      type: 'number',
      value: this.draft.weight != null ? String(this.draft.weight) : '',
      cls: 'a5e-input a5e-input-xs',
    });
    wtInput.oninput = () => (this.draft.weight = wtInput.value ? Number(wtInput.value) : undefined);

    const attLabel = econRow.createEl('label', { cls: 'a5e-inline-controls a5e-small' });
    const attCheck = attLabel.createEl('input', { type: 'checkbox' });
    attCheck.checked = this.draft.requiresAttunement;
    attCheck.onchange = () => (this.draft.requiresAttunement = attCheck.checked);
    attLabel.createSpan({ text: 'Requires Attunement' });

    if (this.draft.category === 'weapon' || this.draft.category === 'magic-item') {
      const weapRow = container.createDiv({ cls: 'a5e-inline-controls' });
      weapRow.style.marginTop = '8px';

      const diceWrap = weapRow.createDiv();
      diceWrap.createDiv({ text: 'Damage Dice', cls: 'a5e-label' });
      const diceIn = diceWrap.createEl('input', {
        type: 'text',
        value: this.draft.damageDice ?? '',
        placeholder: '1d8',
        cls: 'a5e-input a5e-input-xs',
      });
      diceIn.oninput = () => (this.draft.damageDice = diceIn.value.trim() || undefined);

      const typeWrap = weapRow.createDiv();
      typeWrap.createDiv({ text: 'Damage Type', cls: 'a5e-label' });
      const typeIn = typeWrap.createEl('input', {
        type: 'text',
        value: this.draft.damageType ?? '',
        placeholder: 'slashing',
        cls: 'a5e-input',
      });
      typeIn.oninput = () => (this.draft.damageType = typeIn.value.trim() || undefined);

      const abilWrap = weapRow.createDiv();
      abilWrap.createDiv({ text: 'Ability', cls: 'a5e-label' });
      const abilSel = abilWrap.createEl('select', { cls: 'a5e-select' });
      for (const k of ABILITY_KEYS) {
        const opt = abilSel.createEl('option', { value: k, text: k.toUpperCase() });
        if ((this.draft.weaponAbility ?? 'str') === k) opt.selected = true;
      }
      abilSel.onchange = () => (this.draft.weaponAbility = abilSel.value as AbilityKey);

      const rngNorm = weapRow.createDiv();
      rngNorm.createDiv({ text: 'Range (ft)', cls: 'a5e-label' });
      const rnIn = rngNorm.createEl('input', {
        type: 'number',
        value: String(this.draft.rangeNormalFt ?? 5),
        cls: 'a5e-input a5e-input-xs',
      });
      rnIn.onchange = () => (this.draft.rangeNormalFt = Number(rnIn.value) || 5);

      const rngLong = weapRow.createDiv();
      rngLong.createDiv({ text: 'Long (ft)', cls: 'a5e-label' });
      const rlIn = rngLong.createEl('input', {
        type: 'number',
        value: String(this.draft.rangeLongFt ?? this.draft.rangeNormalFt ?? 5),
        cls: 'a5e-input a5e-input-xs',
      });
      rlIn.onchange = () => (this.draft.rangeLongFt = Number(rlIn.value) || 5);

      const rangedLbl = weapRow.createEl('label', { cls: 'a5e-inline-controls a5e-small' });
      const rangedChk = rangedLbl.createEl('input', { type: 'checkbox' });
      rangedChk.checked = Boolean(this.draft.isRanged);
      rangedChk.onchange = () => (this.draft.isRanged = rangedChk.checked);
      rangedLbl.createSpan({ text: 'Ranged' });
    }

    if (this.draft.category === 'armor' || this.draft.category === 'shield') {
      const acRow = container.createDiv({ cls: 'a5e-inline-controls' });
      acRow.style.marginTop = '8px';

      const baseWrap = acRow.createDiv();
      baseWrap.createDiv({ text: 'Base AC / Shield Bonus', cls: 'a5e-label' });
      const baseIn = baseWrap.createEl('input', {
        type: 'number',
        value: String(this.draft.armorBaseAc ?? (this.draft.category === 'shield' ? 2 : 11)),
        cls: 'a5e-input a5e-input-xs',
      });
      baseIn.onchange = () => (this.draft.armorBaseAc = Number(baseIn.value) || 0);

      const dexLbl = acRow.createEl('label', { cls: 'a5e-inline-controls a5e-small' });
      const dexChk = dexLbl.createEl('input', { type: 'checkbox' });
      dexChk.checked = Boolean(this.draft.armorDexBonus);
      dexChk.onchange = () => (this.draft.armorDexBonus = dexChk.checked);
      dexLbl.createSpan({ text: 'Add DEX mod' });

      const stealthLbl = acRow.createEl('label', { cls: 'a5e-inline-controls a5e-small' });
      const stealthChk = stealthLbl.createEl('input', { type: 'checkbox' });
      stealthChk.checked = Boolean(this.draft.stealthDisadvantage);
      stealthChk.onchange = () => (this.draft.stealthDisadvantage = stealthChk.checked);
      stealthLbl.createSpan({ text: 'Stealth Disadv.' });
    }

    const chgRow = container.createDiv({ cls: 'a5e-inline-controls' });
    chgRow.style.marginTop = '8px';

    const maxChgWrap = chgRow.createDiv();
    maxChgWrap.createDiv({ text: 'Charges / Uses (0 = passive)', cls: 'a5e-label' });
    const chgIn = maxChgWrap.createEl('input', {
      type: 'number',
      value: String(this.draft.maxCharges ?? 0),
      cls: 'a5e-input a5e-input-xs',
    });
    chgIn.onchange = () => (this.draft.maxCharges = Math.max(0, Number(chgIn.value) || 0));

    const rechWrap = chgRow.createDiv();
    rechWrap.createDiv({ text: 'Recharge', cls: 'a5e-label' });
    const rechSel = rechWrap.createEl('select', { cls: 'a5e-select' });
    for (const r of RECHARGE_OPTIONS) {
      const opt = rechSel.createEl('option', { value: r, text: r });
      if ((this.draft.chargeRecharge ?? 'none') === r) opt.selected = true;
    }
    rechSel.onchange = () => (this.draft.chargeRecharge = rechSel.value as RestType);

    addField('Description / Effects', (row) => {
      const area = row.createEl('textarea', { cls: 'a5e-input' });
      area.value = this.draft.description;
      area.rows = 5;
      area.style.width = '100%';
      area.oninput = () => (this.draft.description = area.value);
    });
  }

  private renderStepSave(container: HTMLElement): void {
    const card = container.createDiv({ cls: 'a5e-hp-card' });
    card.createEl('h3', { text: this.draft.name || 'Unnamed Item' });
    card.createDiv({
      cls: 'a5e-muted a5e-small',
      text: `${this.draft.category} · ${this.draft.rarity}${this.draft.requiresAttunement ? ' · Requires Attunement' : ''}`,
    });
    if (this.draft.damageDice) {
      card.createDiv({
        cls: 'a5e-small',
        text: `Attack: ${this.draft.damageDice} ${this.draft.damageType ?? ''} (${this.draft.rangeNormalFt ?? 5}/${this.draft.rangeLongFt ?? 5} ft)${this.draft.magicBonus ? ` +${this.draft.magicBonus}` : ''}`,
      });
    }
    if (this.draft.armorBaseAc != null) {
      card.createDiv({
        cls: 'a5e-small',
        text: `AC: ${this.draft.armorBaseAc}${this.draft.armorDexBonus ? ' + DEX' : ''}${this.draft.stealthDisadvantage ? ' (Stealth Disadv.)' : ''}`,
      });
    }
    if (this.draft.maxCharges && this.draft.maxCharges > 0) {
      card.createDiv({
        cls: 'a5e-small',
        text: `Charges: ${this.draft.maxCharges} (recharges on ${this.draft.chargeRecharge ?? 'none'})`,
      });
    }
    if (this.draft.description) {
      card.createEl('p', { cls: 'a5e-small', text: this.draft.description });
    }

    const vaultRow = container.createEl('label', { cls: 'a5e-inline-controls' });
    vaultRow.style.marginTop = '12px';
    const vaultChk = vaultRow.createEl('input', { type: 'checkbox' });
    vaultChk.checked = this.saveToVault;
    vaultChk.onchange = () => (this.saveToVault = vaultChk.checked);
    vaultRow.createSpan({ text: `Save as reusable template in ${this.itemsFolder}/` });

    const pcWrap = container.createDiv();
    pcWrap.style.marginTop = '10px';
    pcWrap.createDiv({ text: 'Also add to PC sheet (optional)', cls: 'a5e-label' });
    const pcSel = pcWrap.createEl('select', { cls: 'a5e-select' });
    pcSel.createEl('option', { value: '', text: '— Do not add to a PC —' });
    const pcs = listPcNotes(this.app);
    for (const f of pcs) {
      const opt = pcSel.createEl('option', { value: f.path, text: f.basename });
      if (this.selectedPcPath === f.path) opt.selected = true;
    }
    pcSel.onchange = () => (this.selectedPcPath = pcSel.value);
  }

  private async handleCreate(): Promise<void> {
    if (!this.draft.name.trim()) {
      new Notice('Enter an item name before creating.');
      return;
    }

    let createdFile: TFile | null = null;
    if (this.saveToVault) {
      createdFile = await saveVaultItem(this.app, this.draft, this.itemsFolder, this.templateName);
      this.draft.sourcePath = createdFile.path;
    }

    if (this.selectedPcPath) {
      const target = this.app.vault.getAbstractFileByPath(this.selectedPcPath);
      if (target instanceof TFile) {
        const sheet = await readPcNote(this.app, target);
        const nextWeapons = this.draft.damageDice
          ? [...(sheet.weapons ?? []), itemToWeaponAttack(this.draft)]
          : sheet.weapons;
        const nextFeatures = [...sheet.features, itemToFeatureEntry(this.draft)];
        await writePcNote(this.app, target, {
          ...sheet,
          weapons: nextWeapons,
          features: nextFeatures,
        });
        new Notice(`Added "${this.draft.name}" to ${sheet.name}.`);
      }
    }

    if (createdFile) {
      new Notice(`Saved custom item note: ${createdFile.path}`);
    } else if (!this.selectedPcPath) {
      new Notice('Select "Save as reusable template" or choose a PC sheet.');
      return;
    }

    this.onCreated?.(createdFile, this.draft);
    this.close();
  }
}
