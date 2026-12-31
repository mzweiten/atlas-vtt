import { ItemView, Notice, WorkspaceLeaf } from 'obsidian';
import { evaluateAttack, evaluateSave, formatMod } from '../rules/attackEval';
import {
  ABILITY_SAVE_OPTIONS,
  SHARED_EVENTS,
  SKILL_ROLL_OPTIONS,
  TOOL_ROLL_OPTIONS,
  type RollChoiceOption,
  type RollRequest,
  type TokenActorSnapshot,
  type WheelActionItem,
} from '../types';

export const VIEW_TYPE_ACTION_WHEEL = 'atlas-5e-action-wheel-view';

interface AtlasApiLike {
  readonly tokens?: {
    list(): readonly { id: string; name?: string; x?: number; y?: number; linkedNote?: string | null }[];
    cellSize(): number | null;
    setColour?(id: string, colour: string | null): void;
  };
  readonly dice?: {
    roll(formula: string, options?: { label?: string }): boolean;
  };
}

export class ActionWheelView extends ItemView {
  private activeTab: 'wheel' | 'requests' = 'wheel';
  private actors: TokenActorSnapshot[] = [];
  private selectedActorId = '';
  private selectedTargetId = '';
  private selectedActionId = '';
  private actionsByActor = new Map<string, WheelActionItem[]>();
  private rollRequests: RollRequest[] = [];
  private selectedReqTokenIds = new Set<string>();
  private selectedReqOptions = new Set<string>();
  private reqDc = 14;
  private reqPrompt = '';

  constructor(
    leaf: WorkspaceLeaf,
    private readonly getAtlasApi: () => AtlasApiLike | null
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_ACTION_WHEEL;
  }

  getDisplayText(): string {
    return '5e Action Wheel';
  }

  getIcon(): string {
    return 'crosshair';
  }

  async onOpen(): Promise<void> {
    this.syncFromVaultAndAtlas();
    this.render();
  }

  focusActor(actorId: string): void {
    this.syncFromVaultAndAtlas();
    this.selectedActorId = actorId;
    this.activeTab = 'wheel';
    this.render();
  }

  addIncomingRollRequest(req: RollRequest): void {
    this.rollRequests = [req, ...this.rollRequests];
    this.activeTab = 'requests';
    this.render();
  }

  syncFromVaultAndAtlas(): void {
    const nextActors: TokenActorSnapshot[] = [];
    const api = this.getAtlasApi();
    const cellPx = Math.max(1, api?.tokens?.cellSize() ?? 70);

    // 1. Read PC sheets from vault frontmatter (synced by atlas-5e-pc-sheet).
    for (const file of this.app.vault.getMarkdownFiles()) {
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (!fm || !fm.atlas_5e_pc) continue;
      const pc = fm.atlas_5e_pc as {
        name?: string;
        armorClass?: number;
        abilities?: Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>;
        savingThrows?: Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', boolean>;
        classes?: { level: number }[];
        weapons?: Array<{
          id: string;
          name: string;
          ability: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
          proficient: boolean;
          magicBonus: number;
          damageDice: string;
          damageType: string;
          rangeNormalFt: number;
          rangeLongFt: number;
          isRanged: boolean;
          equipped: boolean;
        }>;
        spells?: Array<{
          id: string;
          name: string;
          range: string;
          attackOrSave?: string;
          damage?: string;
          prepared?: boolean;
        }>;
      };
      const totalLevel = (pc.classes ?? []).reduce((a, c) => a + (c.level || 0), 0) || 1;
      const prof = Math.floor((Math.max(1, Math.min(20, totalLevel)) - 1) / 4) + 2;
      const id = `pc:${file.path}`;
      nextActors.push({
        id,
        name: pc.name ?? file.basename,
        side: 'pc',
        xFt: nextActors.length * 10,
        yFt: 0,
        elevationFt: 0,
        ac: pc.armorClass ?? 10,
        conditions: [],
        proficiencyBonus: prof,
        abilities: pc.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        savingThrows: pc.savingThrows ?? { str: false, dex: false, con: false, int: false, wis: false, cha: false },
        notePath: file.path,
      });

      const actions: WheelActionItem[] = [];
      for (const w of (pc.weapons ?? []).filter((w) => w.equipped !== false)) {
        actions.push({
          id: `w:${w.id}`,
          name: w.name,
          kind: 'weapon',
          isRanged: w.isRanged,
          rangeNormalFt: w.rangeNormalFt || 5,
          rangeLongFt: w.rangeLongFt || w.rangeNormalFt || 5,
          ability: w.ability,
          proficient: w.proficient,
          magicBonus: w.magicBonus,
          damageDice: w.damageDice,
          damageType: w.damageType,
        });
      }
      if (actions.length === 0) {
        actions.push({
          id: 'w:default-sword',
          name: 'Melee Weapon',
          kind: 'weapon',
          isRanged: false,
          rangeNormalFt: 5,
          rangeLongFt: 5,
          ability: 'str',
          proficient: true,
          damageDice: '1d8',
          damageType: 'slashing',
        });
      }
      for (const s of (pc.spells ?? []).slice(0, 6)) {
        const rangeMatch = s.range.match(/(\d+)/);
        const rangeFt = rangeMatch ? Number(rangeMatch[1]) : 30;
        const saveMatch = s.attackOrSave?.match(/(STR|DEX|CON|INT|WIS|CHA)\s*save/i);
        actions.push({
          id: `s:${s.id}`,
          name: s.name,
          kind: 'spell',
          isRanged: rangeFt > 5,
          rangeNormalFt: rangeFt,
          rangeLongFt: rangeFt,
          saveAbility: saveMatch ? (saveMatch[1].toLowerCase() as TokenActorSnapshot['abilities'] extends Record<infer K, number> ? K : never) : undefined,
          saveDc: 8 + prof + 3,
          damageDice: s.damage,
        });
      }
      this.actionsByActor.set(id, actions);
    }

    // 2. Include live Atlas VTT map tokens when connected.
    for (const tok of api?.tokens?.list() ?? []) {
      const id = `tok:${tok.id}`;
      nextActors.push({
        id,
        name: tok.name || 'Map Token',
        side: 'npc',
        xFt: Math.round(((tok.x ?? 0) / cellPx) * 5),
        yFt: Math.round(((tok.y ?? 0) / cellPx) * 5),
        elevationFt: 0,
        ac: 13,
        conditions: [],
        proficiencyBonus: 2,
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
        savingThrows: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
        notePath: tok.linkedNote ?? undefined,
      });
      if (!this.actionsByActor.has(id)) {
        this.actionsByActor.set(id, [
          { id: 'npc:strike', name: 'Strike', kind: 'weapon', isRanged: false, rangeNormalFt: 5, rangeLongFt: 5, ability: 'str', proficient: true, damageDice: '1d6+1' },
          { id: 'npc:bow', name: 'Ranged Attack', kind: 'weapon', isRanged: true, rangeNormalFt: 80, rangeLongFt: 320, ability: 'dex', proficient: true, damageDice: '1d6+1' },
        ]);
      }
    }

    this.actors = nextActors;
    if (!this.selectedActorId && this.actors[0]) this.selectedActorId = this.actors[0].id;
    if (!this.selectedTargetId && this.actors[1]) this.selectedTargetId = this.actors[1].id;
  }

  render(): void {
    const el = this.containerEl.children[1] as HTMLElement;
    el.empty();
    el.addClass('a5e-wheel-pane');

    const head = el.createDiv({ cls: 'a5e-wheel-head' });
    head.createEl('h3', { text: '5e Action Wheel', cls: 'a5e-wheel-title' });
    const reqBtn = head.createEl('button', { text: 'Request Roll', cls: 'a5e-btn-sm mod-cta' });
    reqBtn.onclick = () => {
      this.activeTab = 'requests';
      this.render();
    };

    const tabs = el.createDiv({ cls: 'a5e-tabs' });
    const t1 = tabs.createEl('button', {
      text: 'Action Wheel & Range',
      cls: this.activeTab === 'wheel' ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
    });
    t1.onclick = () => {
      this.activeTab = 'wheel';
      this.render();
    };
    const t2 = tabs.createEl('button', {
      text: `DM Roll Requests (${this.rollRequests.filter((r) => !r.completed).length})`,
      cls: this.activeTab === 'requests' ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
    });
    t2.onclick = () => {
      this.activeTab = 'requests';
      this.render();
    };

    if (this.activeTab === 'wheel') this.renderWheelTab(el);
    else this.renderRequestsTab(el);
  }

  private renderWheelTab(el: HTMLElement): void {
    if (this.actors.length === 0) {
      el.createEl('p', {
        cls: 'a5e-muted a5e-small',
        text: 'No PC sheets or Atlas map tokens found yet. Create a PC note or connect Atlas VTT.',
      });
      return;
    }

    const pickers = el.createDiv({ cls: 'a5e-form-grid' });
    const actorSel = this.buildActorSelect(pickers, 'Active Token (Attacker)', this.selectedActorId, (id) => {
      this.selectedActorId = id;
      this.selectedActionId = '';
      this.render();
    });
    void actorSel;
    this.buildActorSelect(pickers, 'Target Token', this.selectedTargetId, (id) => {
      this.selectedTargetId = id;
      this.render();
    });

    const attacker = this.actors.find((a) => a.id === this.selectedActorId) ?? this.actors[0];
    const target = this.actors.find((a) => a.id === this.selectedTargetId);
    const actions = this.actionsByActor.get(attacker.id) ?? [];
    if (!this.selectedActionId && actions[0]) this.selectedActionId = actions[0].id;
    const chosenAction = actions.find((a) => a.id === this.selectedActionId) ?? actions[0];

    // Radial SVG Action Wheel
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 280 280');
    svg.classList.add('a5e-wheel-svg');

    const cx = 140;
    const cy = 140;
    // Range rings (decorative preview scaled to chosen action)
    const outerRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    outerRing.setAttribute('cx', String(cx));
    outerRing.setAttribute('cy', String(cy));
    outerRing.setAttribute('r', '128');
    outerRing.setAttribute('fill', 'none');
    outerRing.setAttribute('stroke', chosenAction?.isRanged ? '#f59e0b' : 'var(--background-modifier-border)');
    outerRing.setAttribute('stroke-dasharray', '5 4');
    svg.appendChild(outerRing);

    const innerRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    innerRing.setAttribute('cx', String(cx));
    innerRing.setAttribute('cy', String(cy));
    innerRing.setAttribute('r', '94');
    innerRing.setAttribute('fill', 'var(--background-secondary)');
    innerRing.setAttribute('stroke', 'var(--interactive-accent)');
    innerRing.setAttribute('stroke-width', '2');
    svg.appendChild(innerRing);

    // Center hub
    const hub = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    hub.setAttribute('cx', String(cx));
    hub.setAttribute('cy', String(cy));
    hub.setAttribute('r', '34');
    hub.setAttribute('fill', 'var(--interactive-accent)');
    svg.appendChild(hub);

    const hubText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    hubText.setAttribute('x', String(cx));
    hubText.setAttribute('y', String(cy + 4));
    hubText.setAttribute('text-anchor', 'middle');
    hubText.setAttribute('font-size', '10');
    hubText.setAttribute('font-weight', '700');
    hubText.setAttribute('fill', 'var(--text-on-accent)');
    hubText.textContent = attacker.name.slice(0, 10);
    svg.appendChild(hubText);

    // Radial action nodes around wheel
    const wheelActions = actions.slice(0, 8);
    wheelActions.forEach((act, i) => {
      const angle = (i / Math.max(1, wheelActions.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = cx + Math.cos(angle) * 76;
      const ry = cy + Math.sin(angle) * 76;
      const isSelected = chosenAction?.id === act.id;

      const node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      node.style.cursor = 'pointer';
      node.addEventListener('click', () => {
        this.selectedActionId = act.id;
        this.render();
      });

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', String(rx));
      dot.setAttribute('cy', String(ry));
      dot.setAttribute('r', isSelected ? '24' : '20');
      dot.setAttribute('fill', isSelected ? 'var(--interactive-accent)' : 'var(--background-primary)');
      dot.setAttribute('stroke', act.kind === 'spell' ? '#8b5cf6' : 'var(--text-muted)');
      dot.setAttribute('stroke-width', isSelected ? '2.5' : '1.5');
      node.appendChild(dot);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', String(rx));
      label.setAttribute('y', String(ry + 3));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('font-size', '8');
      label.setAttribute('fill', isSelected ? 'var(--text-on-accent)' : 'var(--text-normal)');
      label.textContent = act.name.slice(0, 7);
      node.appendChild(label);

      svg.appendChild(node);
    });
    el.appendChild(svg);

    // Evaluation & Roll Card
    if (chosenAction && target) {
      const card = el.createDiv({ cls: 'a5e-eval-card' });
      card.createDiv({ text: `${attacker.name} → ${target.name}: ${chosenAction.name}`, cls: 'a5e-bold' });
      card.createDiv({
        text: chosenAction.isRanged
          ? `Range: ${chosenAction.rangeNormalFt} ft (normal) / ${chosenAction.rangeLongFt} ft (long)`
          : `Melee Reach: ${chosenAction.rangeNormalFt} ft`,
        cls: 'a5e-muted a5e-small',
      });

      if (chosenAction.saveAbility && chosenAction.saveDc) {
        const sv = evaluateSave(target, chosenAction.saveAbility, chosenAction.saveDc);
        card.createDiv({
          text: `${target.name} ${sv.saveAbility.toUpperCase()} Save vs DC ${sv.saveDc}: ${sv.formula} (${sv.rollMode})`,
          cls: 'a5e-small',
        });
        const btn = card.createEl('button', { text: `Roll Save (${sv.formula})`, cls: 'a5e-btn-sm mod-cta' });
        btn.disabled = sv.autoFail;
        btn.onclick = () => this.dispatchRoll(sv.formula, `${target.name} ${sv.saveAbility.toUpperCase()} Save`);
      } else {
        const ev = evaluateAttack(attacker, target, chosenAction);
        card.createDiv({
          text: `Distance: ${ev.distanceFt} ft (${ev.rangeBand.replace('_', ' ')}) · Mode: ${ev.rollMode.toUpperCase()} · Bonus: ${formatMod(ev.attackBonus)}`,
          cls: 'a5e-small',
        });
        if (ev.advReasons.length > 0) card.createDiv({ text: `Adv: ${ev.advReasons.join('; ')}`, cls: 'a5e-small a5e-adv' });
        if (ev.disadvReasons.length > 0) card.createDiv({ text: `Disadv: ${ev.disadvReasons.join('; ')}`, cls: 'a5e-small a5e-disadv' });
        const rollRow = card.createDiv({ cls: 'a5e-inline-controls' });
        const rollBtn = rollRow.createEl('button', { text: `Roll Attack (${ev.formula})`, cls: 'a5e-btn-sm mod-cta' });
        rollBtn.onclick = () => this.dispatchRoll(ev.formula, `${attacker.name} — ${chosenAction.name} vs ${target.name}`);
        if (chosenAction.damageDice) {
          const dmgBtn = rollRow.createEl('button', { text: `Roll Damage (${chosenAction.damageDice})`, cls: 'a5e-btn-sm' });
          dmgBtn.onclick = () => this.dispatchRoll(chosenAction.damageDice!, `${chosenAction.name} Damage`);
        }
      }
    }
  }

  private renderRequestsTab(el: HTMLElement): void {
    el.createEl('h4', { text: 'Create DM Roll Request' });
    const promptInput = el.createEl('input', {
      type: 'text',
      placeholder: 'Optional prompt (e.g. Spot the hidden trap)',
      value: this.reqPrompt,
      cls: 'a5e-input',
    });
    promptInput.onchange = () => {
      this.reqPrompt = promptInput.value;
    };

    const dcRow = el.createDiv({ cls: 'a5e-inline-controls' });
    dcRow.createSpan({ text: 'DC:', cls: 'a5e-small a5e-bold' });
    const dcInput = dcRow.createEl('input', { type: 'number', value: String(this.reqDc), cls: 'a5e-input a5e-input-xs' });
    dcInput.onchange = () => {
      this.reqDc = Math.max(1, Number(dcInput.value) || 10);
    };

    // Target tokens
    el.createDiv({ text: 'Target Tokens', cls: 'a5e-label' });
    const tokGrid = el.createDiv({ cls: 'a5e-inline-controls' });
    for (const actor of this.actors) {
      const checked = this.selectedReqTokenIds.has(actor.id);
      const chip = tokGrid.createEl('button', {
        text: checked ? `✓ ${actor.name}` : actor.name,
        cls: checked ? 'a5e-tag a5e-tag-accent' : 'a5e-tag',
      });
      chip.onclick = () => {
        if (checked) this.selectedReqTokenIds.delete(actor.id);
        else this.selectedReqTokenIds.add(actor.id);
        this.render();
      };
    }

    // Multiple ability/save/skill/tool choices
    const allChoices: RollChoiceOption[] = [
      ...ABILITY_SAVE_OPTIONS,
      ...SKILL_ROLL_OPTIONS,
      ...TOOL_ROLL_OPTIONS,
    ];
    el.createDiv({ text: 'Choose Roll Options (Abilities, Saves, Skills & Tools)', cls: 'a5e-label' });
    const optGrid = el.createDiv({ cls: 'a5e-inline-controls' });
    for (const opt of allChoices) {
      const checked = this.selectedReqOptions.has(opt.id);
      const chip = optGrid.createEl('button', {
        text: checked ? `✓ ${opt.label}` : opt.label,
        cls: checked ? 'a5e-tag a5e-tag-accent' : 'a5e-tag',
      });
      chip.onclick = () => {
        if (checked) this.selectedReqOptions.delete(opt.id);
        else this.selectedReqOptions.add(opt.id);
        this.render();
      };
    }

    const sendBtn = el.createEl('button', { text: 'Broadcast Roll Request', cls: 'a5e-btn-sm mod-cta' });
    sendBtn.onclick = () => {
      const targets = this.actors.filter((a) => this.selectedReqTokenIds.has(a.id));
      const opts = allChoices.filter((o) => this.selectedReqOptions.has(o.id));
      if (targets.length === 0 || opts.length === 0) {
        new Notice('Select at least one target token and one roll choice.');
        return;
      }
      const req: RollRequest = {
        id: `req-${Date.now()}`,
        targetTokenIds: targets.map((t) => t.id),
        targetNames: targets.map((t) => t.name),
        options: opts,
        dc: this.reqDc,
        prompt: this.reqPrompt.trim() || undefined,
        createdAt: Date.now(),
        completed: false,
      };
      this.rollRequests = [req, ...this.rollRequests];
      (this.app.workspace as unknown as { trigger(name: string, payload?: unknown): void }).trigger(
        SHARED_EVENTS.ROLL_REQUESTED,
        req
      );
      new Notice(`Roll request sent to ${req.targetNames.join(', ')}: ${opts.map((o) => o.label).join(' OR ')}`);
      this.render();
    };

    // Pending queue
    el.createEl('h4', { text: 'Pending Roll Requests' });
    for (const req of this.rollRequests) {
      const card = el.createDiv({ cls: 'a5e-eval-card' });
      card.createDiv({ text: `Who: ${req.targetNames.join(', ')}`, cls: 'a5e-bold a5e-small' });
      card.createDiv({
        text: `Choices (DC ${req.dc ?? '—'}): ${req.options.map((o) => o.label).join(' / ')}`,
        cls: 'a5e-small',
      });
      if (req.prompt) card.createDiv({ text: req.prompt, cls: 'a5e-muted a5e-small' });
      const done = card.createEl('button', {
        text: req.completed ? 'Completed' : 'Mark Complete',
        cls: 'a5e-btn-xs',
      });
      done.disabled = req.completed;
      done.onclick = () => {
        req.completed = true;
        this.render();
      };
    }
  }

  private buildActorSelect(
    parent: HTMLElement,
    label: string,
    selectedId: string,
    onChange: (id: string) => void
  ): HTMLSelectElement {
    const wrap = parent.createDiv({ cls: 'a5e-field' });
    wrap.createDiv({ text: label, cls: 'a5e-label' });
    const sel = wrap.createEl('select', { cls: 'a5e-select' });
    for (const actor of this.actors) {
      const opt = sel.createEl('option', { value: actor.id, text: `${actor.name} (AC ${actor.ac})` });
      if (actor.id === selectedId) opt.selected = true;
    }
    sel.onchange = () => onChange(sel.value);
    return sel;
  }

  private dispatchRoll(formula: string, label: string): void {
    const api = this.getAtlasApi();
    if (api?.dice?.roll?.(formula, { label })) return;
    new Notice(`${label}: ${formula}`);
  }
}
