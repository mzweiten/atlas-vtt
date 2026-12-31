export type CombatantSide = 'pc' | 'npc';

export type CombatantStatus = 'active' | 'defeated' | 'removed_no_reward';

export interface LegendaryActionDef {
  name: string;
  cost: 1 | 2 | 3;
  description?: string;
}

export interface LairActionDef {
  name: string;
  description?: string;
}

export interface Combatant {
  id: string;
  name: string;
  side: CombatantSide;
  initiative: number;
  ac: number;
  hp: number;
  maxHp: number;
  tempHp: number;
  cr: string; // e.g. '0', '1/8', '1/4', '1/2', '1'..'30'
  xp: number;
  /** Vertical elevation in feet (0 = ground level). */
  elevationFt: number;
  /** Horizontal coordinates in feet on the tactical grid (optional, synced from Atlas when available). */
  xFt: number;
  yFt: number;
  /** Token ID in Atlas VTT if linked. */
  tokenId?: string;
  /** Vault note path for PCs/NPCs so XP can be awarded directly to `atlas_5e_pc`. */
  notePath?: string;
  conditions: string[];
  concentration: boolean;
  status: CombatantStatus;
  /** True for virtual Lair Action initiative entries (initiative 20, loses ties). */
  isLairEntry?: boolean;
  lairActions?: LairActionDef[];
  legendaryMax?: number;
  legendaryUsed?: number;
  legendaryActions?: LegendaryActionDef[];
}

export interface RosterEnemy {
  id: string;
  name: string;
  cr: string;
  count: number;
  ac: number;
  maxHp: number;
  legendaryMax?: number;
  hasLair?: boolean;
}

export type DifficultyRating = 'trivial' | 'easy' | 'medium' | 'hard' | 'deadly';

export interface EncounterBalanceResult {
  partyThresholds: { easy: number; medium: number; hard: number; deadly: number };
  baseXp: number;
  multiplier: number;
  adjustedXp: number;
  rating: DifficultyRating;
  enemyCount: number;
}

export interface LootResult {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
  items: string[];
  totalGpValue: number;
}

export type AoeShape = 'cone' | 'line' | 'cube' | 'cylinder' | 'freeform';

export interface Point2D {
  x: number;
  y: number;
}

export interface AoeTemplate {
  shape: AoeShape;
  originX: number;
  originY: number;
  /** Base elevation of the AoE in feet. */
  elevationFt: number;
  /** Direction in degrees (0 = East/+X, 90 = South/+Y) for Cone/Line/Cube. */
  angleDeg: number;
  /** Length/side/size in feet (Cone length, Line length, Cube side). */
  lengthFt: number;
  /** Width in feet (Line width) or radius in feet (Cylinder radius). */
  widthOrRadiusFt: number;
  /** Vertical height in feet (Cylinder height, default 40). */
  heightFt: number;
  /** Polygon vertices in feet for Freeform shape. */
  polygon: Point2D[];
}

export const SRD_CONDITIONS: readonly string[] = [
  'Blinded',
  'Charmed',
  'Deafened',
  'Exhaustion',
  'Frightened',
  'Grappled',
  'Incapacitated',
  'Invisible',
  'Paralyzed',
  'Petrified',
  'Poisoned',
  'Prone',
  'Restrained',
  'Stunned',
  'Unconscious',
];
