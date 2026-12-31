import type {
  AttackRollEvaluation,
  RangeBand,
  RollMode,
  SaveEvaluation,
  TokenActorSnapshot,
  WheelActionItem,
} from '../types';

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatMod(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

export function distance3dFt(
  a: Pick<TokenActorSnapshot, 'xFt' | 'yFt' | 'elevationFt'>,
  b: Pick<TokenActorSnapshot, 'xFt' | 'yFt' | 'elevationFt'>
): number {
  return Math.round(Math.hypot(a.xFt - b.xFt, a.yFt - b.yFt, a.elevationFt - b.elevationFt));
}

export function classifyRangeBand(distanceFt: number, action: WheelActionItem): RangeBand {
  if (!action.isRanged) {
    return distanceFt <= Math.max(5, action.rangeNormalFt) ? 'melee' : 'out_of_range';
  }
  if (distanceFt <= action.rangeNormalFt) return 'normal';
  if (distanceFt <= Math.max(action.rangeNormalFt, action.rangeLongFt)) return 'long';
  return 'out_of_range';
}

function hasCond(actor: TokenActorSnapshot, name: string): boolean {
  const lower = name.toLowerCase();
  return actor.conditions.some((c) => c.toLowerCase() === lower);
}

export function resolveRollMode(advCount: number, disadvCount: number): RollMode {
  if (advCount > 0 && disadvCount > 0) return 'normal';
  if (advCount > 0) return 'advantage';
  if (disadvCount > 0) return 'disadvantage';
  return 'normal';
}

export function computeAttackBonus(attacker: TokenActorSnapshot, action: WheelActionItem): number {
  if (typeof action.attackBonus === 'number') return action.attackBonus;
  const ab = action.ability ?? (action.isRanged ? 'dex' : 'str');
  const mod = abilityMod(attacker.abilities[ab] ?? 10);
  const prof = action.proficient === false ? 0 : attacker.proficiencyBonus;
  return mod + prof + (action.magicBonus ?? 0);
}

/**
 * Evaluates a 5e (2014) attack roll against a target token, applying range penalties
 * and PHB condition rules for Advantage / Disadvantage (including cancellation).
 */
export function evaluateAttack(
  attacker: TokenActorSnapshot,
  target: TokenActorSnapshot,
  action: WheelActionItem
): AttackRollEvaluation {
  const dist = distance3dFt(attacker, target);
  const rangeBand = classifyRangeBand(dist, action);
  const advReasons: string[] = [];
  const disadvReasons: string[] = [];

  if (rangeBand === 'long') {
    disadvReasons.push(`Long range (${dist} ft > ${action.rangeNormalFt} ft)`);
  }

  // Attacker conditions
  if (hasCond(attacker, 'Blinded')) disadvReasons.push('Attacker is Blinded');
  if (hasCond(attacker, 'Invisible')) advReasons.push('Attacker is Invisible');
  if (hasCond(attacker, 'Poisoned')) disadvReasons.push('Attacker is Poisoned');
  if (hasCond(attacker, 'Prone')) disadvReasons.push('Attacker is Prone');
  if (hasCond(attacker, 'Restrained')) disadvReasons.push('Attacker is Restrained');

  // Target conditions
  if (hasCond(target, 'Blinded')) advReasons.push('Target is Blinded');
  if (hasCond(target, 'Invisible')) disadvReasons.push('Target is Invisible');
  if (hasCond(target, 'Paralyzed')) advReasons.push('Target is Paralyzed');
  if (hasCond(target, 'Petrified')) advReasons.push('Target is Petrified');
  if (hasCond(target, 'Restrained')) advReasons.push('Target is Restrained');
  if (hasCond(target, 'Stunned')) advReasons.push('Target is Stunned');
  if (hasCond(target, 'Unconscious')) advReasons.push('Target is Unconscious');
  if (hasCond(target, 'Prone')) {
    if (dist <= 5) advReasons.push('Target is Prone (within 5 ft)');
    else disadvReasons.push('Target is Prone (>5 ft away)');
  }

  const rollMode = resolveRollMode(advReasons.length, disadvReasons.length);
  const attackBonus = computeAttackBonus(attacker, action);
  const diePart = rollMode === 'advantage' ? '2d20kh1' : rollMode === 'disadvantage' ? '2d20kl1' : '1d20';
  const formula = `${diePart}${formatMod(attackBonus)}`;

  return {
    distanceFt: dist,
    rangeBand,
    inRange: rangeBand !== 'out_of_range',
    rollMode,
    advReasons,
    disadvReasons,
    attackBonus,
    formula,
  };
}

/**
 * Evaluates a target's saving throw against a spell/feature Save DC, including
 * proficiency bonus and 5e (2014) auto-fail / disadvantage conditions.
 */
export function evaluateSave(
  target: TokenActorSnapshot,
  saveAbility: NonNullable<WheelActionItem['saveAbility']>,
  saveDc: number
): SaveEvaluation {
  const saveBonus =
    abilityMod(target.abilities[saveAbility] ?? 10) +
    (target.savingThrows[saveAbility] ? target.proficiencyBonus : 0);

  const reasons: string[] = [];
  let autoFail = false;
  let adv = 0;
  let disadv = 0;

  if (
    (saveAbility === 'str' || saveAbility === 'dex') &&
    (hasCond(target, 'Paralyzed') ||
      hasCond(target, 'Petrified') ||
      hasCond(target, 'Stunned') ||
      hasCond(target, 'Unconscious'))
  ) {
    autoFail = true;
    reasons.push(`Auto-fails ${saveAbility.toUpperCase()} save due to condition`);
  }

  if (saveAbility === 'dex' && hasCond(target, 'Restrained')) {
    disadv += 1;
    reasons.push('Disadvantage on DEX saves (Restrained)');
  }

  const rollMode = resolveRollMode(adv, disadv);
  const diePart = rollMode === 'advantage' ? '2d20kh1' : rollMode === 'disadvantage' ? '2d20kl1' : '1d20';
  return {
    saveAbility,
    saveDc,
    saveBonus,
    rollMode,
    autoFail,
    reasons,
    formula: autoFail ? 'AUTO-FAIL' : `${diePart}${formatMod(saveBonus)}`,
  };
}
