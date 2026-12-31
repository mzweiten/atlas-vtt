import type { App, EventRef, Plugin } from 'obsidian';

/** Minimal public shape of Atlas VTT's frozen `api` object (src/app/api/atlasApi.ts). */
export interface PublicAtlasApi {
  readonly apiVersion?: number;
  readonly atlasVersion?: string;
  readonly tokens?: {
    addMenuItem(item: {
      title: string;
      icon?: string;
      onClick: (token: { id?: string; name?: string; linkedNote?: string | null }) => void;
    }): () => void;
    list(): readonly { id: string; name?: string; linkedNote?: string | null }[];
  };
  readonly dice?: {
    roll(formula: string, options?: { label?: string }): boolean;
  };
  readonly statblocks?: {
    templates(): readonly { id: string; name: string; builtIn: boolean }[];
  };
}

export class AtlasBridge {
  private api: PublicAtlasApi | null = null;
  private menuStop: (() => void) | null = null;
  private readonly refs: EventRef[] = [];
  private onOpenSheetForNote: (notePath: string | null) => void;
  private onStatusChange: (connected: boolean, version?: string) => void;

  constructor(
    private readonly plugin: Plugin,
    callbacks: {
      onOpenSheetForNote: (notePath: string | null) => void;
      onStatusChange?: (connected: boolean, version?: string) => void;
    }
  ) {
    this.onOpenSheetForNote = callbacks.onOpenSheetForNote;
    this.onStatusChange = callbacks.onStatusChange ?? (() => undefined);
  }

  private get app(): App {
    return this.plugin.app;
  }

  start(): void {
    const existing = this.lookupInstalledApi();
    if (existing) {
      this.attach(existing);
    }

    const ws = this.app.workspace as unknown as {
      on(name: string, cb: (...args: unknown[]) => void): EventRef;
      offref(ref: EventRef): void;
    };

    const readyRef = ws.on('atlas-vtt:api-ready', (api: unknown) => {
      if (api && typeof api === 'object') {
        this.attach(api as PublicAtlasApi);
      }
    });
    const unloadRef = ws.on('atlas-vtt:api-unload', () => {
      this.detach();
    });
    this.refs.push(readyRef, unloadRef);
    this.plugin.registerEvent(readyRef);
    this.plugin.registerEvent(unloadRef);
  }

  stop(): void {
    this.detach();
    this.refs.length = 0;
  }

  isConnected(): boolean {
    return this.api !== null;
  }

  getAtlasVersion(): string | undefined {
    return this.api?.atlasVersion;
  }

  roll(formula: string, label?: string): boolean {
    if (!this.api?.dice?.roll) return false;
    try {
      return this.api.dice.roll(formula, label ? { label } : undefined);
    } catch {
      return false;
    }
  }

  private lookupInstalledApi(): PublicAtlasApi | null {
    const plugins = (this.app as unknown as { plugins?: { plugins?: Record<string, { api?: PublicAtlasApi }> } })
      .plugins?.plugins;
    const atlas = plugins?.['atlas-vtt'];
    return atlas?.api ?? null;
  }

  private attach(api: PublicAtlasApi): void {
    this.detach();
    this.api = api;
    if (api.tokens?.addMenuItem) {
      try {
        this.menuStop = api.tokens.addMenuItem({
          title: 'Open 5e PC Sheet',
          icon: 'scroll-text',
          onClick: (token) => {
            this.onOpenSheetForNote(token.linkedNote ?? null);
          },
        });
      } catch (err) {
        console.warn('[atlas-5e-pc-sheet] Could not register token menu item:', err);
      }
    }
    this.onStatusChange(true, api.atlasVersion);
  }

  private detach(): void {
    if (this.menuStop) {
      try {
        this.menuStop();
      } catch {
        // Ignore teardown errors if Atlas already unloaded.
      }
      this.menuStop = null;
    }
    const wasConnected = this.api !== null;
    this.api = null;
    if (wasConnected) {
      this.onStatusChange(false);
    }
  }
}
