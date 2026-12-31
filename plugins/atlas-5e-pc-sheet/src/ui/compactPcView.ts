import { ItemView, Notice, TFile, WorkspaceLeaf } from 'obsidian';
import {
  formatClassSummary,
  formatSigned,
  proficiencyBonus,
  totalCharacterLevel,
} from '../rules/abilities';
import { applyDamage, applyHealing, totalHitDiceCounts } from '../rules/hpAndRest';
import { spellAttackBonus, spellSaveDc } from '../rules/spellcasting';
import { listPcNotes, readPcNote, writePcNote } from '../storage/pcNoteStore';
import type { PcSheetData, PluginSettings } from '../types';
import { CharacterCreatorModal } from './characterCreatorModal';
import { FullPcSheetModal } from './fullPcSheetModal';
import { LevelUpModal } from './levelUpModal';
import { RestModal } from './restModal';

export const VIEW_TYPE_PC_SHEET = 'atlas-5e-pc-sheet-view';

export class CompactPcView extends ItemView {
  private currentFile: TFile | null = null;
  private sheet: PcSheetData | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly getSettings: () => PluginSettings,
    private readonly onRoll: (formula: string, label: string) => void,
    private readonly isAtlasConnected: () => boolean
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_PC_SHEET;
  }

  getDisplayText(): string {
    return '5e PC Sheet';
  }

  getIcon(): string {
    return 'scroll-text';
  }

  async onOpen(): Promise<void> {
    const notes = listPcNotes(this.app);
    if (notes.length > 0 && !this.currentFile) {
      await this.loadFile(notes[0]);
    } else {
      this.render();
    }
  }

  async loadFile(file: TFile): Promise<void> {
    this.currentFile = file;
    this.sheet = await readPcNote(this.app, file);
    this.render();
  }

  private async updateSheet(next: PcSheetData): Promise<void> {
    this.sheet = next;
    if (this.currentFile) {
      await writePcNote(this.app, this.currentFile, next);
    }
    this.render();
  }

  render(): void {
    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass('a5e-compact-pane');

    // Top selector bar
    const top = container.createDiv({ cls: 'a5e-pane-top' });
    const select = top.createEl('select', { cls: 'a5e-select' });
    const pcs = listPcNotes(this.app);
    if (pcs.length === 0) {
      select.createEl('option', { value: '', text: 'No PC notes yet' });
    } else {
      for (const f of pcs) {
        const opt = select.createEl('option', { value: f.path, text: f.basename });
        if (this.currentFile?.path === f.path) opt.selected = true;
      }
    }
    select.onchange = async () => {
      const target = pcs.find((f) => f.path === select.value);
      if (target) await this.loadFile(target);
    };

    const newBtn = top.createEl('button', { text: '+', cls: 'a5e-btn-sm', title: 'New 5e PC (Character Creation Wizard)' });
    newBtn.onclick = () => {
      new CharacterCreatorModal(this.app, this.getSettings(), (file) => {
        void (async () => {
          await this.loadFile(file);
          this.openFullModal();
        })();
      }).open();
    };

    if (!this.sheet || !this.currentFile) {
      container.createEl('p', {
        cls: 'a5e-muted a5e-small',
        text: 'Select or create a PC note (+) to view and edit spells, slots, HP, hit dice, rests, feats, and features.',
      });
      return;
    }

    const s = this.sheet;
    const totalLvl = totalCharacterLevel(s.classes);
    const prof = proficiencyBonus(totalLvl);

    // Identity + Atlas badge
    const header = container.createDiv({ cls: 'a5e-pane-header' });
    const titleWrap = header.createDiv();
    titleWrap.createEl('h3', { text: s.name, cls: 'a5e-pane-title' });
    titleWrap.createDiv({ text: formatClassSummary(s.classes), cls: 'a5e-muted a5e-small' });
    const badge = header.createSpan({
      text: this.isAtlasConnected() ? 'Atlas Connected' : 'Standalone',
      cls: this.isAtlasConnected() ? 'a5e-tag a5e-tag-accent' : 'a5e-tag',
    });
    badge.title = this.isAtlasConnected() ? 'Rolls routed to Atlas VTT dice engine' : 'Atlas VTT API not active; local mode';

    // Vital strip
    const vitals = container.createDiv({ cls: 'a5e-vital-strip' });
    const ac = vitals.createDiv({ cls: 'a5e-vital' });
    ac.createDiv({ text: 'AC', cls: 'a5e-label' });
    ac.createDiv({ text: String(s.armorClass), cls: 'a5e-vital-val' });

    const profBox = vitals.createDiv({ cls: 'a5e-vital' });
    profBox.createDiv({ text: 'PROF', cls: 'a5e-label' });
    profBox.createDiv({ text: formatSigned(prof), cls: 'a5e-vital-val' });

    const spd = vitals.createDiv({ cls: 'a5e-vital' });
    spd.createDiv({ text: 'SPD', cls: 'a5e-label' });
    spd.createDiv({ text: s.speed, cls: 'a5e-vital-val' });

    const hd = totalHitDiceCounts(s);
    const hdBox = vitals.createDiv({ cls: 'a5e-vital' });
    hdBox.createDiv({ text: 'HD', cls: 'a5e-label' });
    hdBox.createDiv({ text: `${hd.available}/${hd.total}`, cls: 'a5e-vital-val' });

    // HP Bar + Quick Controls
    const hpPct = s.hp.max > 0 ? Math.max(0, Math.min(100, Math.round((s.hp.current / s.hp.max) * 100))) : 0;
    const hpCard = container.createDiv({ cls: 'a5e-hp-card' });
    const hpTop = hpCard.createDiv({ cls: 'a5e-hp-top' });
    hpTop.createSpan({ text: `HP ${s.hp.current} / ${s.hp.max}`, cls: 'a5e-bold' });
    if (s.hp.temp > 0) hpTop.createSpan({ text: `+${s.hp.temp} temp`, cls: 'a5e-tag a5e-tag-accent' });
    const track = hpCard.createDiv({ cls: 'a5e-hp-track' });
    const fill = track.createDiv({ cls: 'a5e-hp-fill' });
    fill.style.width = `${hpPct}%`;

    const hpCtrls = hpCard.createDiv({ cls: 'a5e-inline-controls' });
    const deltaInput = hpCtrls.createEl('input', { type: 'number', value: '1', cls: 'a5e-input a5e-input-xs' });
    deltaInput.min = '1';
    const dmg = hpCtrls.createEl('button', { text: '− Dmg', cls: 'a5e-btn-sm' });
    dmg.onclick = () => void this.updateSheet(applyDamage(s, Number(deltaInput.value) || 0));
    const heal = hpCtrls.createEl('button', { text: '+ Heal', cls: 'a5e-btn-sm' });
    heal.onclick = () => void this.updateSheet(applyHealing(s, Number(deltaInput.value) || 0));

    // Spellcasting summary + compact slot pips
    const slotLevels = Object.keys(s.spellSlots).sort((a, b) => Number(a) - Number(b));
    if (slotLevels.length > 0 || s.pactSlots.max > 0) {
      const spBox = container.createDiv({ cls: 'a5e-section' });
      const spHead = spBox.createDiv({ cls: 'a5e-section-head' });
      spHead.createSpan({ text: 'Spell Slots', cls: 'a5e-label' });
      const dc = spellSaveDc(s);
      const atk = spellAttackBonus(s);
      if (dc !== null && atk !== null) {
        const rollAtk = spHead.createEl('button', { text: `DC ${dc} · ${formatSigned(atk)}`, cls: 'a5e-roll-chip' });
        rollAtk.onclick = () => this.onRoll(`1d20${formatSigned(atk)}`, `${s.name} Spell Attack`);
      }

      for (const lvl of slotLevels) {
        const tr = s.spellSlots[lvl];
        this.renderMiniSlotRow(spBox, `L${lvl}`, tr.max, tr.used, (nextUsed) => {
          void this.updateSheet({
            ...s,
            spellSlots: { ...s.spellSlots, [lvl]: { ...tr, used: nextUsed } },
          });
        });
      }
      if (s.pactSlots.max > 0) {
        this.renderMiniSlotRow(spBox, `P${s.pactSlots.slotLevel}`, s.pactSlots.max, s.pactSlots.used, (nextUsed) => {
          void this.updateSheet({ ...s, pactSlots: { ...s.pactSlots, used: nextUsed } });
        });
      }
    }

    // Tracked features with limited uses
    const tracked = s.features.filter((f) => f.maxUses > 0);
    if (tracked.length > 0) {
      const fBox = container.createDiv({ cls: 'a5e-section' });
      fBox.createDiv({ text: 'Tracked Features', cls: 'a5e-label' });
      for (const feat of tracked.slice(0, 6)) {
        const row = fBox.createDiv({ cls: 'a5e-mini-row' });
        row.createSpan({ text: feat.name, cls: 'a5e-small' });
        const rem = Math.max(0, feat.maxUses - feat.used);
        const btn = row.createEl('button', { text: `${rem}/${feat.maxUses}`, cls: 'a5e-count-pill' });
        btn.title = 'Click to spend 1 use (Shift-click to restore)';
        btn.onclick = (evt) => {
          const nextUsed = evt.shiftKey ? Math.max(0, feat.used - 1) : Math.min(feat.maxUses, feat.used + 1);
          void this.updateSheet({
            ...s,
            features: s.features.map((item) => (item.id === feat.id ? { ...item, used: nextUsed } : item)),
          });
        };
      }
    }

    // Footer Actions
    const actions = container.createDiv({ cls: 'a5e-pane-actions' });
    const sr = actions.createEl('button', { text: 'Short Rest', cls: 'a5e-btn-sm' });
    sr.onclick = () => new RestModal(this.app, 'short', s, (out) => void this.updateSheet(out.sheet)).open();
    const lr = actions.createEl('button', { text: 'Long Rest', cls: 'a5e-btn-sm' });
    lr.onclick = () => new RestModal(this.app, 'long', s, (out) => void this.updateSheet(out.sheet)).open();

    const lvlUp = container.createEl('button', { text: 'Level Up', cls: 'a5e-btn-full a5e-btn-sm' });
    lvlUp.onclick = () => new LevelUpModal(this.app, s, this.getSettings(), (updated) => void this.updateSheet(updated)).open();
    const expand = container.createEl('button', { text: 'Expand Full Sheet', cls: 'mod-cta a5e-btn-full' });
    expand.onclick = () => this.openFullModal();
  }

  private renderMiniSlotRow(
    container: HTMLElement,
    label: string,
    max: number,
    used: number,
    onChange: (nextUsed: number) => void
  ): void {
    const row = container.createDiv({ cls: 'a5e-slot-row' });
    row.createSpan({ text: label, cls: 'a5e-small a5e-bold' });
    const pips = row.createDiv({ cls: 'a5e-pips' });
    const rem = Math.max(0, max - used);
    for (let i = 0; i < max; i++) {
      const filled = i < rem;
      const pip = pips.createEl('button', { cls: filled ? 'a5e-slot-pip a5e-slot-full' : 'a5e-slot-pip' });
      pip.onclick = () => onChange(filled ? used + 1 : Math.max(0, used - 1));
    }
  }

  private openFullModal(): void {
    if (!this.sheet || !this.currentFile) {
      new Notice('Select a PC note first.');
      return;
    }
    new FullPcSheetModal(
      this.app,
      this.currentFile,
      this.sheet,
      this.getSettings(),
      this.onRoll,
      (updated) => {
        this.sheet = updated;
        this.render();
      }
    ).open();
  }
}
