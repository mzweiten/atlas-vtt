import type { AoeTemplate, Combatant, Point2D } from '../types';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Ray-casting point-in-polygon check for Freeform AoE shapes. */
export function pointInPolygon(px: number, py: number, polygon: readonly Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Tests whether a combatant at `(xFt, yFt, elevationFt)` falls inside the AoE template.
 * - Cone: 5e width-equals-distance cone (half-angle = atan(0.5) ≈ 26.565°) + vertical tolerance within length.
 * - Line: rectangle of `lengthFt` × `widthOrRadiusFt` rotated by `angleDeg`.
 * - Cube: axis/rotated square of side `lengthFt` extending forward from origin + vertical height = `lengthFt`.
 * - Cylinder: circle of radius `widthOrRadiusFt` + vertical range `[elevationFt, elevationFt + heightFt]`.
 * - Freeform: polygon vertices in feet (ignores elevation unless heightFt > 0).
 */
export function isCombatantInAoe(
  target: Pick<Combatant, 'xFt' | 'yFt' | 'elevationFt'>,
  aoe: AoeTemplate
): boolean {
  const dx = target.xFt - aoe.originX;
  const dy = target.yFt - aoe.originY;
  const dz = target.elevationFt - aoe.elevationFt;

  const rad = toRad(aoe.angleDeg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Rotate target into AoE local frame where +X is the template's forward axis.
  const localForward = dx * cos + dy * sin;
  const localSide = -dx * sin + dy * cos;

  switch (aoe.shape) {
    case 'cone': {
      if (localForward < 0 || localForward > aoe.lengthFt) return false;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > aoe.lengthFt + 1e-6) return false;
      const halfWidthAtDist = localForward * 0.5;
      return Math.abs(localSide) <= halfWidthAtDist + 1e-6 && Math.abs(dz) <= halfWidthAtDist + 2.5;
    }

    case 'line': {
      const halfW = aoe.widthOrRadiusFt / 2;
      const verticalOk = Math.abs(dz) <= Math.max(halfW, 5);
      return (
        verticalOk &&
        localForward >= 0 &&
        localForward <= aoe.lengthFt + 1e-6 &&
        Math.abs(localSide) <= halfW + 1e-6
      );
    }

    case 'cube': {
      const halfS = aoe.lengthFt / 2;
      return (
        localForward >= 0 &&
        localForward <= aoe.lengthFt + 1e-6 &&
        Math.abs(localSide) <= halfS + 1e-6 &&
        dz >= -2.5 &&
        dz <= aoe.lengthFt + 2.5
      );
    }

    case 'cylinder': {
      const horizDist = Math.hypot(dx, dy);
      return (
        horizDist <= aoe.widthOrRadiusFt + 1e-6 &&
        dz >= -2.5 &&
        dz <= aoe.heightFt + 2.5
      );
    }

    case 'freeform': {
      const in2d = pointInPolygon(target.xFt, target.yFt, aoe.polygon);
      if (!in2d) return false;
      if (aoe.heightFt > 0) return dz >= -2.5 && dz <= aoe.heightFt + 2.5;
      return true;
    }
  }
}

export function findImpactedCombatants(combatants: readonly Combatant[], aoe: AoeTemplate): Combatant[] {
  return combatants.filter((c) => !c.isLairEntry && c.status === 'active' && isCombatantInAoe(c, aoe));
}
