import { App, Modal, Notice } from 'obsidian';
import { abilityModifier } from '../rules/abilities';
import { performLongRest, performShortRest, type RestOutcome } from '../rules/hpAndRest';
import type { PcSheetData } from '../types';

export class RestModal extends Modal {
  private readonly diceToSpend: Record<string, number> = {};

  constructor(
    app: App,
    private readonly mode: 'short' | 'long',
    private readonly sheet: PcSheetData,
    private readonly onApply: (outcome: RestOutcome) => void,
    private readonly rollDie?: (die: number) => number
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('a5e-modal');

    if (this.mode === 'short') {
      this.renderShortRest(contentEl);
    } else {
      this.renderLongRest(contentEl);
    }
  }

  private renderShortRest(el: HTMLElement): void {
    el.createEl('h2', { text: `Short Rest — ${this.sheet.name}` });
    const conMod = abilityModifier(this.sheet.abilities.con);
    el.createEl('p', {
      cls: 'a5e-muted',
      text: `Spend hit dice to regain HP (roll + CON ${conMod >= 0 ? `+${conMod}` : conMod} per die). Pact Magic slots and short-rest features reset automatically.`,
    });

    const pools = Object.entries(this.sheet.hitDice);
    if (pools.length === 0) {
      el.createEl('p', { text: 'No hit dice configured.' });
    } else {
      const list = el.createDiv({ cls: 'a5e-rest-pools' });
      for (const [key, pool] of pools) {
        const available = Math.max(0, pool.total - pool.spent);
        this.diceToSpend[key] = 0;

        const row = list.createDiv({ cls: 'a5e-rest-row' });
        row.createSpan({ text: `${pool.total}d${pool.die} (${available} available)`, cls: 'a5e-bold' });

        const controls = row.createDiv({ cls: 'a5e-inline-controls' });
        const countEl = controls.createSpan({ text: '0', cls: 'a5e-count-pill' });

        const minus = controls.createEl('button', { text: '−', cls: 'a5e-btn-sm' });
        minus.onclick = () => {
          this.diceToSpend[key] = Math.max(0, (this.diceToSpend[key] ?? 0) - 1);
          countEl.setText(String(this.diceToSpend[key]));
        };
        const plus = controls.createEl('button', { text: '+', cls: 'a5e-btn-sm' });
        plus.onclick = () => {
          this.diceToSpend[key] = Math.min(available, (this.diceToSpend[key] ?? 0) + 1);
          countEl.setText(String(this.diceToSpend[key]));
        };
      }
    }

    const shortFeatures = this.sheet.features.filter((f) => f.recharge === 'short' && f.used > 0);
    if (shortFeatures.length > 0) {
      el.createEl('h4', { text: 'Features to reset' });
      const ul = el.createEl('ul', { cls: 'a5e-compact-list' });
      for (const f of shortFeatures) {
        ul.createEl('li', { text: `${f.name} (${f.used}/${f.maxUses} used)` });
      }
    }

    if (this.sheet.pactSlots.max > 0 && this.sheet.pactSlots.used > 0) {
      el.createEl('p', {
        text: `Pact Magic: restores ${this.sheet.pactSlots.used} slot(s) of level ${this.sheet.pactSlots.slotLevel}.`,
      });
    }

    const footer = el.createDiv({ cls: 'a5e-modal-footer' });
    const cancel = footer.createEl('button', { text: 'Cancel' });
    cancel.onclick = () => this.close();

    const confirm = footer.createEl('button', { text: 'Take short rest', cls: 'mod-cta' });
    confirm.onclick = () => {
      const roller = this.rollDie ?? ((die: number) => Math.floor(Math.random() * die) + 1);
      const outcome = performShortRest(this.sheet, this.diceToSpend, roller);
      this.onApply(outcome);
      new Notice(
        `Short Rest complete: +${outcome.hpRecovered} HP (${outcome.hitDiceSpent} HD spent), ${outcome.pactSlotsRecovered} Pact slot(s) & ${outcome.featuresReset.length} feature(s) reset.`
      );
      this.close();
    };
  }

  private renderLongRest(el: HTMLElement): void {
    el.createEl('h2', { text: `Long Rest — ${this.sheet.name}` });
    el.createEl('p', {
      cls: 'a5e-muted',
      text: 'Restores HP to max, clears temp HP and death saves, recovers half your total Hit Dice (min 1), and resets all spell slots, pact magic, and short/long/dawn features.',
    });

    const footer = el.createDiv({ cls: 'a5e-modal-footer' });
    const cancel = footer.createEl('button', { text: 'Cancel' });
    cancel.onclick = () => this.close();

    const confirm = footer.createEl('button', { text: 'Take long rest', cls: 'mod-cta' });
    confirm.onclick = () => {
      const outcome = performLongRest(this.sheet);
      this.onApply(outcome);
      new Notice(
        `Long Rest complete: +${outcome.hpRecovered} HP, ${outcome.hitDiceRecovered} HD recovered, ${outcome.slotsRecovered} slot(s) & ${outcome.featuresReset.length} feature(s) reset.`
      );
      this.close();
    };
  }
}
