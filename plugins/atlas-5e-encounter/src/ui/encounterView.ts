import { ItemView, Notice, TFile, WorkspaceLeaf } from 'obsidian';
import type { EncounterAtlasBridge } from '../atlas/atlasBridge';
import { findImpactedCombatants } from '../rules/aoeGeometry';
import {
  calculateCombatXpAward,
  CR_TO_XP,
  evaluateEncounterBalance,
  rollTreasure,
  xpForCr,
} from '../rules/balancer';
import {
  advanceTurn,
  createLairActionEntry,
  distance3dFt,
  sortInitiative,
  spendLegendaryAction,
  toggleCondition,
} from '../rules/combatEngine';
import {
  SRD_CONDITIONS,
  type AoeShape,
  type AoeTemplate,
  type Combatant,
  type LootResult,
  type RosterEnemy,
} from '../types';

export const VIEW_TYPE_ENCOUNTER = 'atlas-5e-encounter-view';

type TabId = 'combat' | 'balancer' | 'elevation' | 'aoe';

export class EncounterView extends ItemView {
  private activeTab: TabId = 'combat';
  private combatants: Combatant[] = [];
  private activeIndex = 0;
  private round = 1;
  private lastLoot: LootResult | null = null;

  // Balancer state
  private partyLevelsText = '6, 6, 6';
  private roster: RosterEnemy[] = [
    { id: 'r1', name: 'Goblin', cr: '1/4', count: 4, ac: 15, maxHp: 7 },
  ];

  // Elevation state
  private distFromId = '';
  private distToId = '';

  // AoE state
  private aoe: AoeTemplate = {
    shape: 'cone',
    originX: 0,
    originY: 0,
    elevationFt: 0,
    angleDeg: 0,
    lengthFt: 30,
    widthOrRadiusFt: 5,
    heightFt: 40,
    polygon: [
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 20, y: 20 },
      { x: -5, y: 15 },
    ],
  };

  constructor(
    leaf: WorkspaceLeaf,
    private readonly atlas: EncounterAtlasBridge
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_ENCOUNTER;
  }

  getDisplayText(): string {
    return '5e Encounter & AoE';
  }

  getIcon(): string {
    return 'swords';
  }

  async onOpen(): Promise<void> {
    this.render();
  }

  addCombatant(c: Combatant): void {
    this.combatants = sortInitiative([...this.combatants, c]);
    this.render();
  }

  addLairFor(ownerName: string): void {
    this.combatants = sortInitiative([...this.combatants, createLairActionEntry(ownerName)]);
    this.render();
  }

  render(): void {
    const el = this.containerEl.children[1] as HTMLElement;
    el.empty();
    el.addClass('a5e-enc-pane');

    const head = el.createDiv({ cls: 'a5e-enc-head' });
    head.createEl('h3', { text: '5e Encounter & AoE', cls: 'a5e-enc-title' });
    head.createSpan({
      text: this.atlas.isConnected() ? 'Atlas Connected' : 'Standalone',
      cls: this.atlas.isConnected() ? 'a5e-tag a5e-tag-accent' : 'a5e-tag',
    });

    const tabs = el.createDiv({ cls: 'a5e-tabs' });
    const defs: Array<{ id: TabId; label: string }> = [
      { id: 'combat', label: `Combat (${this.combatants.length})` },
      { id: 'balancer', label: 'Balancer & Loot' },
      { id: 'elevation', label: 'Elevation (3D)' },
      { id: 'aoe', label: 'AoE Tool' },
    ];
    for (const t of defs) {
      const btn = tabs.createEl('button', {
        text: t.label,
        cls: t.id === this.activeTab ? 'a5e-tab a5e-tab-active' : 'a5e-tab',
      });
      btn.onclick = () => {
        this.activeTab = t.id;
        this.render();
      };
    }

    const body = el.createDiv({ cls: 'a5e-enc-body' });
    if (this.activeTab === 'combat') this.renderCombat(body);
    else if (this.activeTab === 'balancer') this.renderBalancer(body);
    else if (this.activeTab === 'elevation') this.renderElevation(body);
    else this.renderAoe(body);
  }

  private renderCombat(el: HTMLElement): void {
    const top = el.createDiv({ cls: 'a5e-inline-controls' });
    top.createSpan({ text: `Round ${this.round}`, cls: 'a5e-bold' });
    const nextBtn = top.createEl('button', { text: 'Next Turn ▶', cls: 'a5e-btn-sm mod-cta' });
    nextBtn.onclick = () => {
      const res = advanceTurn(this.combatants, this.activeIndex, this.round);
      this.combatants = res.combatants;
      this.activeIndex = res.activeIndex;
      this.round = res.round;
      if (res.lairTriggered) {
        new Notice('Lair Action triggered (Initiative 20)!');
      }
      this.render();
    };

    const syncBtn = top.createEl('button', { text: 'Pull PCs from Vault', cls: 'a5e-btn-sm' });
    syncBtn.onclick = () => this.pullVaultPcs();

    const endBtn = top.createEl('button', { text: 'End Combat & Award XP', cls: 'a5e-btn-sm' });
    endBtn.onclick = () => void this.endCombatAndAwardXp();

    const active = this.combatants[this.activeIndex];
    if (active?.isLairEntry) {
      const banner = el.createDiv({ cls: 'a5e-lair-banner' });
      banner.createDiv({ text: `LAIR ACTION TURN: ${active.name}`, cls: 'a5e-bold' });
      for (const la of active.lairActions ?? []) {
        banner.createDiv({ text: `• ${la.name}: ${la.description ?? ''}`, cls: 'a5e-small' });
      }
    }

    if (this.combatants.length === 0) {
      el.createEl('p', {
        cls: 'a5e-muted a5e-small',
        text: 'No combatants yet. Pull PCs from your vault, right-click tokens in Atlas VTT ("Add to 5e Encounter"), or send enemies from the Balancer tab.',
      });
      return;
    }

    const list = el.createDiv({ cls: 'a5e-combat-list' });
    this.combatants.forEach((c, idx) => {
      const card = list.createDiv({
        cls: [
          'a5e-combat-card',
          idx === this.activeIndex ? 'a5e-active-turn' : '',
          c.status !== 'active' ? 'a5e-inactive-card' : '',
        ]
          .filter(Boolean)
          .join(' '),
      });

      const row = card.createDiv({ cls: 'a5e-enc-head' });
      const left = row.createDiv({ cls: 'a5e-inline-controls' });
      left.createSpan({ text: String(c.initiative), cls: 'a5e-init-badge' });
      left.createSpan({ text: c.name, cls: 'a5e-bold' });
      left.createSpan({ text: c.isLairEntry ? 'LAIR' : c.side.toUpperCase(), cls: 'a5e-tag' });
      if (c.elevationFt !== 0) left.createSpan({ text: `${c.elevationFt} ft`, cls: 'a5e-tag a5e-tag-accent' });
      if (c.status === 'defeated') left.createSpan({ text: 'Defeated', cls: 'a5e-tag' });
      if (c.status === 'removed_no_reward') left.createSpan({ text: 'Removed (No XP/Loot)', cls: 'a5e-tag' });

      if (!c.isLairEntry) {
        const right = row.createDiv({ cls: 'a5e-inline-controls' });
        right.createSpan({ text: `AC ${c.ac} · HP ${c.hp}/${c.maxHp}`, cls: 'a5e-small' });
        const dmg = right.createEl('button', { text: '−5', cls: 'a5e-btn-xs' });
        dmg.onclick = () => this.adjustHp(c.id, -5);
        const heal = right.createEl('button', { text: '+5', cls: 'a5e-btn-xs' });
        heal.onclick = () => this.adjustHp(c.id, 5);
      }

      // Legendary Actions strip
      if ((c.legendaryMax ?? 0) > 0) {
        const legRow = card.createDiv({ cls: 'a5e-inline-controls a5e-small' });
        const rem = Math.max(0, (c.legendaryMax ?? 0) - (c.legendaryUsed ?? 0));
        legRow.createSpan({ text: `Legendary: ${rem}/${c.legendaryMax}`, cls: 'a5e-bold' });
        for (const cost of [1, 2, 3] as const) {
          const btn = legRow.createEl('button', { text: `Use ${cost}`, cls: 'a5e-btn-xs' });
          btn.disabled = rem < cost;
          btn.onclick = () => {
            this.combatants = this.combatants.map((item) =>
              item.id === c.id ? spendLegendaryAction(item, cost) : item
            );
            this.render();
          };
        }
      }

      // Conditions + Status actions
      if (!c.isLairEntry) {
        const condRow = card.createDiv({ cls: 'a5e-inline-controls' });
        for (const cond of c.conditions) {
          const pill = condRow.createEl('button', { text: `${cond} ×`, cls: 'a5e-tag a5e-tag-accent' });
          pill.onclick = () => {
            this.combatants = this.combatants.map((item) =>
              item.id === c.id ? toggleCondition(item, cond) : item
            );
            this.render();
          };
        }
        const addCond = condRow.createEl('select', { cls: 'a5e-select a5e-select-xs' });
        addCond.createEl('option', { value: '', text: '+ Cond' });
        for (const s of SRD_CONDITIONS) addCond.createEl('option', { value: s, text: s });
        addCond.onchange = () => {
          if (!addCond.value) return;
          this.combatants = this.combatants.map((item) =>
            item.id === c.id ? toggleCondition(item, addCond.value) : item
          );
          this.render();
        };

        const concBtn = condRow.createEl('button', {
          text: c.concentration ? 'Conc ●' : 'Conc',
          cls: c.concentration ? 'a5e-btn-xs mod-cta' : 'a5e-btn-xs',
        });
        concBtn.onclick = () => {
          this.combatants = this.combatants.map((item) =>
            item.id === c.id ? { ...item, concentration: !item.concentration } : item
          );
          this.render();
        };

        if (c.side === 'npc') {
          const defeat = condRow.createEl('button', { text: 'Defeat (XP)', cls: 'a5e-btn-xs' });
          defeat.onclick = () => this.setStatus(c.id, 'defeated');

          const removeNoReward = condRow.createEl('button', {
            text: 'Remove (No Loot/XP)',
            cls: 'a5e-btn-xs',
            title: 'Remove enemy from combat without awarding XP or loot',
          });
          removeNoReward.onclick = () => this.setStatus(c.id, 'removed_no_reward');
        }
      }
    });
  }

  private renderBalancer(el: HTMLElement): void {
    const pWrap = el.createDiv({ cls: 'a5e-field' });
    pWrap.createDiv({ text: 'Party Levels (comma-separated, e.g. 6, 6, 6, 7)', cls: 'a5e-label' });
    const pInput = pWrap.createEl('input', { type: 'text', value: this.partyLevelsText, cls: 'a5e-input' });
    pInput.onchange = () => {
      this.partyLevelsText = pInput.value;
      this.render();
    };

    const partyLevels = this.partyLevelsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1);

    // Enemy roster rows
    el.createEl('h4', { text: 'Encounter Enemies' });
    for (let i = 0; i < this.roster.length; i++) {
      const r = this.roster[i];
      const row = el.createDiv({ cls: 'a5e-roster-row' });
      const nameIn = row.createEl('input', { type: 'text', value: r.name, cls: 'a5e-input' });
      nameIn.onchange = () => {
        r.name = nameIn.value;
      };
      const crSel = row.createEl('select', { cls: 'a5e-select a5e-select-xs' });
      for (const cr of Object.keys(CR_TO_XP)) {
        const o = crSel.createEl('option', { value: cr, text: `CR ${cr}` });
        if (cr === r.cr) o.selected = true;
      }
      crSel.onchange = () => {
        r.cr = crSel.value;
        this.render();
      };
      const qtyIn = row.createEl('input', { type: 'number', value: String(r.count), cls: 'a5e-input a5e-input-xs' });
      qtyIn.min = '1';
      qtyIn.onchange = () => {
        r.count = Math.max(1, Number(qtyIn.value) || 1);
        this.render();
      };
      const del = row.createEl('button', { text: '×', cls: 'a5e-btn-xs' });
      del.onclick = () => {
        this.roster.splice(i, 1);
        this.render();
      };
    }

    const addRow = el.createDiv({ cls: 'a5e-inline-controls' });
    const addEnemy = addRow.createEl('button', { text: '+ Add Enemy', cls: 'a5e-btn-sm' });
    addEnemy.onclick = () => {
      this.roster.push({ id: `r-${Date.now()}`, name: 'Orc', cr: '1/2', count: 2, ac: 13, maxHp: 15 });
      this.render();
    };
    const pushBtn = addRow.createEl('button', { text: 'Send to Combat', cls: 'a5e-btn-sm mod-cta' });
    pushBtn.onclick = () => {
      let added = 0;
      for (const r of this.roster) {
        for (let k = 1; k <= r.count; k++) {
          const init = Math.floor(Math.random() * 20) + 1;
          this.combatants.push({
            id: `npc-${Date.now()}-${added}`,
            name: r.count > 1 ? `${r.name} #${k}` : r.name,
            side: 'npc',
            initiative: init,
            ac: r.ac,
            hp: r.maxHp,
            maxHp: r.maxHp,
            tempHp: 0,
            cr: r.cr,
            xp: xpForCr(r.cr),
            elevationFt: 0,
            xFt: (added % 5) * 10,
            yFt: Math.floor(added / 5) * 10,
            conditions: [],
            concentration: false,
            status: 'active',
            legendaryMax: r.legendaryMax,
            legendaryUsed: 0,
          });
          added++;
        }
        if (r.hasLair) this.combatants.push(createLairActionEntry(r.name));
      }
      this.combatants = sortInitiative(this.combatants);
      this.activeTab = 'combat';
      new Notice(`Added ${added} enemy token(s) to combat.`);
      this.render();
    };

    const bal = evaluateEncounterBalance(partyLevels, this.roster);
    const summary = el.createDiv({ cls: 'a5e-balance-box' });
    summary.createDiv({
      text: `Difficulty: ${bal.rating.toUpperCase()}`,
      cls: `a5e-rating-badge a5e-rating-${bal.rating}`,
    });
    summary.createDiv({
      text: `Base XP: ${bal.baseXp.toLocaleString()} × ${bal.multiplier} = Adjusted ${bal.adjustedXp.toLocaleString()} XP`,
      cls: 'a5e-small',
    });
    summary.createDiv({
      text: `Thresholds — Easy: ${bal.partyThresholds.easy} · Med: ${bal.partyThresholds.medium} · Hard: ${bal.partyThresholds.hard} · Deadly: ${bal.partyThresholds.deadly}`,
      cls: 'a5e-muted a5e-small',
    });

    // Loot generator
    const lootBtns = el.createDiv({ cls: 'a5e-inline-controls' });
    const indBtn = lootBtns.createEl('button', { text: 'Roll Individual Loot', cls: 'a5e-btn-sm' });
    indBtn.onclick = () => {
      const enemies = this.roster.flatMap((r) => Array.from({ length: r.count }, () => ({ cr: r.cr })));
      this.lastLoot = rollTreasure(enemies, 'individual');
      this.render();
    };
    const hoardBtn = lootBtns.createEl('button', { text: 'Roll Hoard Loot', cls: 'a5e-btn-sm' });
    hoardBtn.onclick = () => {
      const enemies = this.roster.flatMap((r) => Array.from({ length: r.count }, () => ({ cr: r.cr })));
      this.lastLoot = rollTreasure(enemies, 'hoard');
      this.render();
    };

    if (this.lastLoot) {
      const lBox = el.createDiv({ cls: 'a5e-balance-box' });
      const l = this.lastLoot;
      lBox.createDiv({
        text: `Coins: ${l.cp} cp · ${l.sp} sp · ${l.ep} ep · ${l.gp} gp · ${l.pp} pp (~${l.totalGpValue} gp)`,
        cls: 'a5e-small a5e-bold',
      });
      if (l.items.length > 0) {
        lBox.createDiv({ text: `Items: ${l.items.join(', ')}`, cls: 'a5e-small' });
      }
    }
  }

  private renderElevation(el: HTMLElement): void {
    const active = this.combatants.filter((c) => !c.isLairEntry && c.status === 'active');
    if (active.length === 0) {
      el.createEl('p', { cls: 'a5e-muted a5e-small', text: 'Add combatants first to use the vertical elevation plane.' });
      return;
    }

    // Side-view SVG cross-section (-10 ft to +100 ft)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 360 170');
    svg.classList.add('a5e-elev-svg');

    const groundY = 140;
    const scaleY = 1.1; // 1 px ≈ 0.9 ft -> 100 ft at y=30
    const ground = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    ground.setAttribute('x1', '0');
    ground.setAttribute('y1', String(groundY));
    ground.setAttribute('x2', '360');
    ground.setAttribute('y2', String(groundY));
    ground.setAttribute('stroke', 'var(--text-muted)');
    ground.setAttribute('stroke-dasharray', '4 3');
    svg.appendChild(ground);

    active.forEach((c, i) => {
      const x = 35 + ((i * 290) / Math.max(1, active.length - 1 || 1)) * (active.length === 1 ? 0 : 1);
      const y = Math.max(14, Math.min(160, groundY - c.elevationFt * scaleY));

      const stalk = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      stalk.setAttribute('x1', String(x));
      stalk.setAttribute('y1', String(groundY));
      stalk.setAttribute('x2', String(x));
      stalk.setAttribute('y2', String(y));
      stalk.setAttribute('stroke', 'var(--interactive-accent)');
      stalk.setAttribute('stroke-opacity', '0.5');
      svg.appendChild(stalk);

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('r', '7');
      dot.setAttribute('fill', c.side === 'pc' ? 'var(--interactive-accent)' : '#ef4444');
      svg.appendChild(dot);

      const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      lbl.setAttribute('x', String(x));
      lbl.setAttribute('y', String(Math.max(10, y - 10)));
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('font-size', '9');
      lbl.setAttribute('fill', 'var(--text-normal)');
      lbl.textContent = `${c.name.slice(0, 8)} (${c.elevationFt}')`;
      svg.appendChild(lbl);
    });
    el.appendChild(svg);

    // Quick elevation controls
    for (const c of active) {
      const row = el.createDiv({ cls: 'a5e-enc-head a5e-elev-row' });
      row.createSpan({ text: `${c.name}: ${c.elevationFt} ft`, cls: 'a5e-small a5e-bold' });
      const ctrls = row.createDiv({ cls: 'a5e-inline-controls' });
      for (const delta of [-5, 5, 10]) {
        const b = ctrls.createEl('button', { text: delta > 0 ? `+${delta}'` : `${delta}'`, cls: 'a5e-btn-xs' });
        b.onclick = () => {
          this.combatants = this.combatants.map((item) =>
            item.id === c.id ? { ...item, elevationFt: item.elevationFt + delta } : item
          );
          this.render();
        };
      }
      const zero = ctrls.createEl('button', { text: "0'", cls: 'a5e-btn-xs' });
      zero.onclick = () => {
        this.combatants = this.combatants.map((item) =>
          item.id === c.id ? { ...item, elevationFt: 0 } : item
        );
        this.render();
      };
    }

    // 3D Distance checker
    if (active.length >= 2) {
      if (!this.distFromId) this.distFromId = active[0].id;
      if (!this.distToId) this.distToId = active[1].id;
      const dBox = el.createDiv({ cls: 'a5e-balance-box' });
      dBox.createDiv({ text: '3D Distance Calculator', cls: 'a5e-label' });
      const row = dBox.createDiv({ cls: 'a5e-inline-controls' });
      const s1 = row.createEl('select', { cls: 'a5e-select a5e-select-xs' });
      const s2 = row.createEl('select', { cls: 'a5e-select a5e-select-xs' });
      for (const c of active) {
        const o1 = s1.createEl('option', { value: c.id, text: c.name });
        if (c.id === this.distFromId) o1.selected = true;
        const o2 = s2.createEl('option', { value: c.id, text: c.name });
        if (c.id === this.distToId) o2.selected = true;
      }
      s1.onchange = () => {
        this.distFromId = s1.value;
        this.render();
      };
      s2.onchange = () => {
        this.distToId = s2.value;
        this.render();
      };
      const a = active.find((c) => c.id === this.distFromId);
      const b = active.find((c) => c.id === this.distToId);
      if (a && b) {
        row.createSpan({ text: `${distance3dFt(a, b)} ft (3D)`, cls: 'a5e-bold' });
      }
    }
  }

  private renderAoe(el: HTMLElement): void {
    const form = el.createDiv({ cls: 'a5e-form-grid' });
    const shapeWrap = form.createDiv({ cls: 'a5e-field' });
    shapeWrap.createDiv({ text: 'AoE Shape', cls: 'a5e-label' });
    const shapeSel = shapeWrap.createEl('select', { cls: 'a5e-select' });
    for (const s of ['cone', 'line', 'cube', 'cylinder', 'freeform'] as AoeShape[]) {
      const o = shapeSel.createEl('option', { value: s, text: s.charAt(0).toUpperCase() + s.slice(1) });
      if (s === this.aoe.shape) o.selected = true;
    }
    shapeSel.onchange = () => {
      this.aoe.shape = shapeSel.value as AoeShape;
      this.render();
    };

    const addNum = (label: string, val: number, onChange: (v: number) => void): void => {
      const w = form.createDiv({ cls: 'a5e-field' });
      w.createDiv({ text: label, cls: 'a5e-label' });
      const inp = w.createEl('input', { type: 'number', value: String(val), cls: 'a5e-input' });
      inp.onchange = () => {
        onChange(Number(inp.value) || 0);
        this.render();
      };
    };

    addNum('Origin X (ft)', this.aoe.originX, (v) => (this.aoe.originX = v));
    addNum('Origin Y (ft)', this.aoe.originY, (v) => (this.aoe.originY = v));
    addNum('Elevation (ft)', this.aoe.elevationFt, (v) => (this.aoe.elevationFt = v));
    addNum('Angle (°)', this.aoe.angleDeg, (v) => (this.aoe.angleDeg = v));
    addNum(this.aoe.shape === 'cube' ? 'Side (ft)' : 'Length (ft)', this.aoe.lengthFt, (v) => (this.aoe.lengthFt = Math.max(5, v)));
    addNum(this.aoe.shape === 'cylinder' ? 'Radius (ft)' : 'Width (ft)', this.aoe.widthOrRadiusFt, (v) => (this.aoe.widthOrRadiusFt = Math.max(5, v)));
    if (this.aoe.shape === 'cylinder' || this.aoe.shape === 'freeform') {
      addNum('Height (ft)', this.aoe.heightFt, (v) => (this.aoe.heightFt = Math.max(0, v)));
    }

    if (this.aoe.shape === 'freeform') {
      const polyWrap = el.createDiv({ cls: 'a5e-field' });
      polyWrap.createDiv({ text: 'Freeform Polygon Vertices (x,y per line in ft)', cls: 'a5e-label' });
      const ta = polyWrap.createEl('textarea', { cls: 'a5e-textarea' });
      ta.value = this.aoe.polygon.map((p) => `${p.x},${p.y}`).join('\n');
      ta.onchange = () => {
        this.aoe.polygon = ta.value
          .split('\n')
          .map((line) => line.split(',').map((n) => Number(n.trim())))
          .filter((pair) => pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
          .map(([x, y]) => ({ x, y }));
        this.render();
      };
    }

    const impacted = findImpactedCombatants(this.combatants, this.aoe);
    const hitBox = el.createDiv({ cls: 'a5e-balance-box' });
    hitBox.createDiv({
      text: `Impacted Tokens (${impacted.length})`,
      cls: 'a5e-bold a5e-small',
    });
    hitBox.createDiv({
      text: impacted.length > 0 ? impacted.map((c) => c.name).join(', ') : 'None inside template',
      cls: 'a5e-small a5e-muted',
    });

    const btns = el.createDiv({ cls: 'a5e-inline-controls' });
    const hl = btns.createEl('button', { text: 'Highlight Impacted on Atlas', cls: 'a5e-btn-sm mod-cta' });
    hl.onclick = () => {
      const ids = impacted.map((c) => c.tokenId).filter((id): id is string => Boolean(id));
      this.atlas.highlightTokens(ids, '#ef4444');
      new Notice(`Highlighted ${ids.length} linked token(s) on Atlas map.`);
    };
    const clr = btns.createEl('button', { text: 'Clear Highlights', cls: 'a5e-btn-sm' });
    clr.onclick = () => {
      this.atlas.clearHighlights();
      new Notice('Cleared AoE token highlights.');
    };
  }

  private adjustHp(id: string, delta: number): void {
    this.combatants = this.combatants.map((c) => {
      if (c.id !== id) return c;
      const hp = Math.max(0, Math.min(c.maxHp, c.hp + delta));
      return { ...c, hp };
    });
    this.render();
  }

  private setStatus(id: string, status: Combatant['status']): void {
    this.combatants = this.combatants.map((c) => (c.id === id ? { ...c, status } : c));
    this.render();
  }

  private pullVaultPcs(): void {
    const existingPaths = new Set(this.combatants.map((c) => c.notePath).filter(Boolean));
    let added = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (!fm || (fm.role !== 'pc' && !fm.atlas_5e_pc)) continue;
      if (existingPaths.has(file.path)) continue;
      const pc = fm.atlas_5e_pc as { name?: string; armorClass?: number; hp?: { current?: number; max?: number; temp?: number } } | undefined;
      this.combatants.push({
        id: `pc:${file.path}`,
        name: pc?.name ?? String(fm.name ?? file.basename),
        side: 'pc',
        initiative: 10,
        ac: pc?.armorClass ?? Number(fm.ac ?? 10),
        hp: pc?.hp?.current ?? Number(fm.hp ?? 10),
        maxHp: pc?.hp?.max ?? Number(fm.hp_max ?? fm.hp ?? 10),
        tempHp: pc?.hp?.temp ?? 0,
        cr: '0',
        xp: 0,
        elevationFt: 0,
        xFt: added * 5,
        yFt: 0,
        notePath: file.path,
        conditions: [],
        concentration: false,
        status: 'active',
      });
      added++;
    }
    this.combatants = sortInitiative(this.combatants);
    new Notice(added > 0 ? `Added ${added} PC(s) from vault.` : 'No new PC notes found.');
    this.render();
  }

  private async endCombatAndAwardXp(): Promise<void> {
    const award = calculateCombatXpAward(this.combatants);
    if (award.totalXp === 0) {
      new Notice('Combat ended: 0 XP awarded (no defeated enemies eligible for XP).');
      return;
    }

    let updatedCount = 0;
    for (const pc of this.combatants.filter((c) => c.side === 'pc' && c.notePath)) {
      const file = this.app.vault.getAbstractFileByPath(pc.notePath!);
      if (!(file instanceof TFile)) continue;
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        const data = fm.atlas_5e_pc as { levelingMode?: string; xp?: number } | undefined;
        if (data && data.levelingMode === 'xp') {
          data.xp = (data.xp ?? 0) + award.xpPerPc;
          updatedCount++;
        }
      });
    }

    const loot = rollTreasure(award.defeatedEnemies, 'individual');
    this.lastLoot = loot;
    new Notice(
      `Combat ended! ${award.totalXp} XP total (${award.xpPerPc} XP each for ${award.pcCount} PCs; applied to ${updatedCount} XP-mode sheet(s)). Loot: ~${loot.totalGpValue} gp.`
    );
    this.activeTab = 'balancer';
    this.render();
  }
}
