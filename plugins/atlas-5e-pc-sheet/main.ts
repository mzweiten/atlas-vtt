import { Notice, Plugin, TFile, WorkspaceLeaf } from 'obsidian';
import { AtlasBridge } from './src/atlas/atlasBridge';
import { PcSheetSettingTab } from './src/settingsTab';
import { readPcNote } from './src/storage/pcNoteStore';
import { DEFAULT_SETTINGS, type PluginSettings } from './src/types';
import { CharacterCreatorModal } from './src/ui/characterCreatorModal';
import { CompactPcView, VIEW_TYPE_PC_SHEET } from './src/ui/compactPcView';
import { CustomItemWizardModal } from './src/ui/customItemWizardModal';
import { FullPcSheetModal } from './src/ui/fullPcSheetModal';

export default class AtlasPcSheetPlugin extends Plugin {
  settings: PluginSettings = { ...DEFAULT_SETTINGS };
  private atlas!: AtlasBridge;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.atlas = new AtlasBridge(this, {
      onOpenSheetForNote: (notePath) => {
        void this.openSheetForPath(notePath);
      },
      onStatusChange: () => {
        this.refreshOpenViews();
      },
    });
    this.atlas.start();

    this.registerView(VIEW_TYPE_PC_SHEET, (leaf: WorkspaceLeaf) => {
      return new CompactPcView(
        leaf,
        () => this.settings,
        (formula, label) => this.rollDice(formula, label),
        () => this.atlas.isConnected()
      );
    });

    this.addRibbonIcon('scroll-text', 'Open 5e PC Sheet Pane', () => {
      void this.activateCompactView();
    });

    this.addCommand({
      id: 'open-compact-pc-pane',
      name: 'Open 5e PC Sheet pane',
      callback: () => void this.activateCompactView(),
    });

    this.addCommand({
      id: 'open-full-pc-sheet-active',
      name: 'Open full 5e PC sheet for active note',
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) void this.openFullModalForFile(file);
        return true;
      },
    });

    this.addCommand({
      id: 'create-new-5e-pc',
      name: 'Create new 5e PC note',
      callback: () => {
        new CharacterCreatorModal(this.app, this.settings, (file) => {
          void (async () => {
            await this.activateCompactView(file);
            await this.openFullModalForFile(file);
          })();
        }).open();
      },
    });

    this.addCommand({
      id: 'open-custom-item-wizard',
      name: 'Open custom item wizard (from template)',
      callback: () => {
        new CustomItemWizardModal(this.app, this.settings, () => {
          this.refreshOpenViews();
        }).open();
      },
    });

    this.addSettingTab(new PcSheetSettingTab(this.app, this));
  }

  onunload(): void {
    this.atlas?.stop();
  }

  async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<PluginSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private rollDice(formula: string, label: string): void {
    if (this.settings.useAtlasDiceWhenAvailable && this.atlas.roll(formula, label)) {
      return;
    }
    // Lightweight local fallback when Atlas VTT is not running.
    const match = formula.trim().match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    if (!match) {
      new Notice(`${label}: ${formula}`);
      return;
    }
    const count = Math.max(1, Number(match[1] || 1));
    const sides = Math.max(2, Number(match[2]));
    const mod = Number(match[3] || 0);
    const rolls: number[] = [];
    let total = mod;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(Math.random() * sides) + 1;
      rolls.push(r);
      total += r;
    }
    const modText = mod === 0 ? '' : mod > 0 ? `+${mod}` : `${mod}`;
    new Notice(`${label}: ${total} [${rolls.join(', ')}${modText}]`);
  }

  private async activateCompactView(file?: TFile): Promise<CompactPcView | null> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_PC_SHEET);
    const leaf = leaves[0] ?? this.app.workspace.getRightLeaf(false);
    if (!leaf) return null;
    await leaf.setViewState({ type: VIEW_TYPE_PC_SHEET, active: true });
    await this.app.workspace.revealLeaf(leaf);
    const view = leaf.view;
    if (view instanceof CompactPcView) {
      if (file) await view.loadFile(file);
      return view;
    }
    return null;
  }

  private async openSheetForPath(notePath: string | null): Promise<void> {
    if (!notePath) {
      await this.activateCompactView();
      return;
    }
    const target = this.app.vault.getAbstractFileByPath(notePath);
    if (target instanceof TFile) {
      await this.activateCompactView(target);
    } else {
      new Notice(`Linked PC note not found: ${notePath}`);
    }
  }

  private async openFullModalForFile(file: TFile): Promise<void> {
    const sheet = await readPcNote(this.app, file);
    new FullPcSheetModal(
      this.app,
      file,
      sheet,
      this.settings,
      (formula, label) => this.rollDice(formula, label),
      () => this.refreshOpenViews()
    ).open();
  }

  private refreshOpenViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_PC_SHEET)) {
      if (leaf.view instanceof CompactPcView) {
        leaf.view.render();
      }
    }
  }
}
