import { EventRef, Plugin, WorkspaceLeaf } from 'obsidian';
import { SHARED_EVENTS, type RollRequest } from './src/types';
import { ActionWheelView, VIEW_TYPE_ACTION_WHEEL } from './src/ui/actionWheelView';

interface AtlasApiLike {
  readonly tokens?: {
    list(): readonly { id: string; name?: string; x?: number; y?: number; linkedNote?: string | null }[];
    cellSize(): number | null;
    addMenuItem(item: { title: string; icon?: string; onClick: (token: { id?: string }) => void }): () => void;
    setColour?(id: string, colour: string | null): void;
  };
  readonly dice?: {
    roll(formula: string, options?: { label?: string }): boolean;
  };
}

export default class AtlasActionWheelPlugin extends Plugin {
  private api: AtlasApiLike | null = null;
  private menuStop: (() => void) | null = null;

  async onload(): Promise<void> {
    this.registerView(
      VIEW_TYPE_ACTION_WHEEL,
      (leaf: WorkspaceLeaf) => new ActionWheelView(leaf, () => this.api)
    );

    this.addRibbonIcon('crosshair', 'Open 5e action wheel', () => {
      void this.activateView();
    });

    this.addCommand({
      id: 'open-action-wheel',
      name: 'Open 5e action wheel & roll requests',
      callback: () => void this.activateView(),
    });

    const existing = this.lookupApi();
    if (existing) this.attachApi(existing);

    const ws = this.app.workspace as unknown as {
      on(name: string, cb: (...args: unknown[]) => void): EventRef;
    };
    this.registerEvent(ws.on('atlas-vtt:api-ready', (api: unknown) => {
      if (api && typeof api === 'object') this.attachApi(api);
    }));
    this.registerEvent(ws.on('atlas-vtt:api-unload', () => this.detachApi()));
    this.registerEvent(ws.on(SHARED_EVENTS.PC_DATA_UPDATED, () => this.refreshViews()));
    this.registerEvent(ws.on(SHARED_EVENTS.ROLL_REQUESTED, (req: unknown) => {
      if (!req || typeof req !== 'object') return;
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ACTION_WHEEL)) {
        if (leaf.view instanceof ActionWheelView) {
          // Only append externally triggered requests.
          void req as RollRequest;
          leaf.view.render();
        }
      }
    }));
  }

  onunload(): void {
    this.detachApi();
  }

  private lookupApi(): AtlasApiLike | null {
    const plugins = (this.app as unknown as { plugins?: { plugins?: Record<string, { api?: AtlasApiLike }> } })
      .plugins?.plugins;
    return plugins?.['atlas-vtt']?.api ?? null;
  }

  private attachApi(api: AtlasApiLike): void {
    this.detachApi();
    this.api = api;
    if (api.tokens?.addMenuItem) {
      this.menuStop = api.tokens.addMenuItem({
        title: 'Open Action Wheel',
        icon: 'crosshair',
        onClick: (tok) => {
          void (async () => {
            const view = await this.activateView();
            if (view && tok.id) view.focusActor(`tok:${tok.id}`);
          })();
        },
      });
    }
    this.refreshViews();
  }

  private detachApi(): void {
    this.menuStop?.();
    this.menuStop = null;
    this.api = null;
  }

  private refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ACTION_WHEEL)) {
      if (leaf.view instanceof ActionWheelView) {
        leaf.view.syncFromVaultAndAtlas();
        leaf.view.render();
      }
    }
  }

  private async activateView(): Promise<ActionWheelView | null> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ACTION_WHEEL);
    const leaf = leaves[0] ?? this.app.workspace.getRightLeaf(false);
    if (!leaf) return null;
    await leaf.setViewState({ type: VIEW_TYPE_ACTION_WHEEL, active: true });
    await this.app.workspace.revealLeaf(leaf);
    return leaf.view instanceof ActionWheelView ? leaf.view : null;
  }
}
