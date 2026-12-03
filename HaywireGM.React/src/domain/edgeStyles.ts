import type { GraphEdgeModel } from '@/types/visualization';
import { getRelationshipCategory, getRelationshipColor } from '@/domain/relationshipMetadata';
import { getCategoryLineDash } from '@/domain/entityVisuals';

export const STRONG_NEGATIVE_COLOR = '#ef4444';
export const MILD_NEGATIVE_COLOR = '#f97316';

export interface EdgeLineStyle {
  type: string;
  color: string;
  dash: number[];
}

export interface EdgeStyle {
  width: number;
  /** One line per distinct relationship type; multiple lines are drawn side by side (stacked). */
  lines: EdgeLineStyle[];
}

/**
 * Attitude aggregation rule (see `aggregateAttitudeScore`): the aggregate
 * edge uses the attitude with the greatest magnitude, negative on ties.
 * Negative aggregates override line colors (<= -3 red, < 0 orange).
 */
export function getEdgeStyle(edge: Pick<GraphEdgeModel, 'relationships' | 'attitudeScore'>): EdgeStyle {
  const magnitude = Math.abs(edge.attitudeScore);
  const override = edge.attitudeScore <= -3 ? STRONG_NEGATIVE_COLOR : edge.attitudeScore < 0 ? MILD_NEGATIVE_COLOR : null;

  const seen = new Set<string>();
  const lines: EdgeLineStyle[] = [];
  for (const detail of edge.relationships) {
    if (seen.has(detail.type)) continue;
    seen.add(detail.type);
    lines.push({
      type: detail.type,
      color: override ?? getRelationshipColor(detail.type),
      dash: getCategoryLineDash(getRelationshipCategory(detail.type)),
    });
  }
  return { width: 1.5 + magnitude * 0.5, lines };
}
