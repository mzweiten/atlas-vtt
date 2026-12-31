import type { EventRef, Plugin } from 'obsidian';

export interface AtlasTokenInfo {
  id: string;
  name?: string;
  x?: number;
  y?: number;
  linkedNote?: string | null;
}

interface PublicAtlasApi {
  readonly atlasVersion?: string;
  readonly tokens?: {
    list(): readonly AtlasTokenInfo[];
    cellSize(): number | null;
    onChange(cb: () => void): () => void;
    setColour?(id: string, colour: string | null): void;
    addMenuItem(item: {
      title: string;
      icon?: string;
      onClick: (token: AtlasTokenInfo) => void;
    }): () => void;
  };
  readonly dice?: {
    roll(formula: string, options?: { label?: string }): boolean;
  };
}

export class EncounterAtlasBridge {
  private api: PublicAtlasApi | null = null;
  private menuStop: (() => void) | null = null;
  private changeStop: (() => void) | null = null;
  private readonly highlightedIds = new Set<string>();
  private readonly refs: EventRef[] = [];

  constructor(
    private readonly plugin: Plugin,
    private readonly callbacks: {
      onAddTokenToEncounter: (token: AtlasTokenInfo) => void;
      onTokensChanged?: () => void;
    }
  ) {}

  start(): void {
    const existing = this.lookupApi();
    if (existing) this.attach(existing);

    const ws = this.plugin.app.workspace as unknown as {
      on(name: string, cb: (...args: unknown[]) => void): EventRef;
    };
    const r1 = ws.on('atlas-vtt:api-ready', (api: unknown) => {
      if (api && typeof api === 'object') this.attach(api as PublicAtlasApi);
    });
    const r2 = ws.on('atlas-vtt:api-unload', () => this.detach());
    this.refs.push(r1, r2);
    this.plugin.registerEvent(r1);
    this.plugin.registerEvent(r2);
  }

  stop(): void {
    this.clearHighlights();
    this.detach();
  }

  isConnected(): boolean {
    return this.api !== null;
  }

  listTokens(): readonly AtlasTokenInfo[] {
    return this.api?.tokens?.list() ?? [];
  }

  cellSizePx(): number {
    return this.api?.tokens?.cellSize() ?? 70;
  }

  roll(formula: string, label?: string): boolean {
    if (!this.api?.dice?.roll) return false;
    try {
      return this.api.dice.roll(formula, label ? { label } : undefined);
    } catch {
      return false;
    }
  }

  /** Highlights impacted tokens on the Atlas VTT map via public `api.tokens.setColour`. */
  highlightTokens(tokenIds: readonly string[], color = '#ef4444'): void {
    this.clearHighlights();
    if (!this.api?.tokens?.setColour) return;
    for (const id of tokenIds) {
      try {
        this.api.tokens.setColour(id, color);
        this.highlightedIds.add(id);
      } catch {
        // Ignore if a token was removed from the active map.
      }
    }
  }

  clearHighlights(): void {
    if (!this.api?.tokens?.setColour) {
      this.highlightedIds.clear();
      return;
    }
    for (const id of this.highlightedIds) {
      try {
        this.api.tokens.setColour(id, null);
      } catch {
        // Ignore teardown errors.
      }
    }
    this.highlightedIds.clear();
  }

  private lookupApi(): PublicAtlasApi | null {
    const plugins = (this.plugin.app as unknown as { plugins?: { plugins?: Record<string, { api?: PublicAtlasApi }> } })
      .plugins?.plugins;
    return plugins?.['atlas-vtt']?.api ?? null;
  }

  private attach(api: PublicAtlasApi): void {
    this.detach();
    this.api = api;
    if (api.tokens?.addMenuItem) {
      this.menuStop = api.tokens.addMenuItem({
        title: 'Add to 5e Encounter',
        icon: 'swords',
        onClick: (token) => this.callbacks.onAddTokenToEncounter(token),
      });
    }
    if (api.tokens?.onChange && this.callbacks.onTokensChanged) {
      this.changeStop = api.tokens.onChange(() => this.callbacks.onTokensChanged?.());
    }
  }

  private detach(): void {
    this.menuStop?.();
    this.menuStop = null;
    this.changeStop?.();
    this.changeStop = null;
    this.api = null;
  }
}
