import { Plugin, WorkspaceLeaf } from 'obsidian';
import { EncounterAtlasBridge } from './src/atlas/atlasBridge';
import { EncounterView, VIEW_TYPE_ENCOUNTER } from './src/ui/encounterView';

export default class AtlasEncounterPlugin extends Plugin {
  private atlas!: EncounterAtlasBridge;

  async onload(): Promise<void> {
    this.atlas = new EncounterAtlasBridge(this, {
      onAddTokenToEncounter: (token) => {
        void (async () => {
        const view = await this.activateView();
        if (!view) return;
        const cellPx = Math.max(1, this.atlas.cellSizePx());
        view.addCombatant({
          id: `tok:${token.id}`,
          name: token.name || 'Token',
          side: 'npc',
          initiative: Math.floor(Math.random() * 20) + 1,
          ac: 12,
          hp: 20,
          maxHp: 20,
          tempHp: 0,
          cr: '1/2',
          xp: 100,
          elevationFt: 0,
          xFt: Math.round(((token.x ?? 0) / cellPx) * 5),
          yFt: Math.round(((token.y ?? 0) / cellPx) * 5),
          tokenId: token.id,
          notePath: token.linkedNote ?? undefined,
          conditions: [],
          concentration: false,
          status: 'active',
        });
        })();
      },
    });
    this.atlas.start();

    this.registerView(VIEW_TYPE_ENCOUNTER, (leaf: WorkspaceLeaf) => new EncounterView(leaf, this.atlas));

    this.addRibbonIcon('swords', 'Open 5e Encounter & AoE', () => {
      void this.activateView();
    });

    this.addCommand({
      id: 'open-encounter-pane',
      name: 'Open 5e Encounter & AoE pane',
      callback: () => void this.activateView(),
    });
  }

  onunload(): void {
    this.atlas?.stop();
  }

  private async activateView(): Promise<EncounterView | null> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_ENCOUNTER);
    const leaf = existing[0] ?? this.app.workspace.getRightLeaf(false);
    if (!leaf) return null;
    await leaf.setViewState({ type: VIEW_TYPE_ENCOUNTER, active: true });
    await this.app.workspace.revealLeaf(leaf);
    return leaf.view instanceof EncounterView ? leaf.view : null;
  }
}
