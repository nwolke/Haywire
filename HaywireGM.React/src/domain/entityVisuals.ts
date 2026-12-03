import type { EntityType } from '@/types/entity';
import type { RelationshipCategory } from '@/types/visualization';

/**
 * Visual encodings that do not rely on color alone (Story 4.3): each entity
 * type has its own shape, each relationship category its own line pattern.
 */
export type NodeShape = 'circle' | 'diamond' | 'hexagon';

export interface EntityVisual {
  label: string;
  shape: NodeShape;
  innerColor: string;
  outerColor: string;
  glowColor: string;
  borderColor: string;
  labelColor: string;
}

export const ENTITY_VISUALS: Record<EntityType, EntityVisual> = {
  npc: {
    label: 'NPC',
    shape: 'circle',
    innerColor: '#c77dff',
    outerColor: '#9d4edd',
    glowColor: 'rgba(157, 78, 221, 0.6)',
    borderColor: '#e0aaff',
    labelColor: '#e0aaff',
  },
  pc: {
    label: 'PC',
    shape: 'diamond',
    innerColor: '#4ade80',
    outerColor: '#22c55e',
    glowColor: 'rgba(34, 197, 94, 0.6)',
    borderColor: '#86efac',
    labelColor: '#86efac',
  },
  organization: {
    label: 'Organization',
    shape: 'hexagon',
    innerColor: '#60a5fa',
    outerColor: '#3b82f6',
    glowColor: 'rgba(59, 130, 246, 0.6)',
    borderColor: '#93c5fd',
    labelColor: '#93c5fd',
  },
};

export function getEntityVisual(type: EntityType | string | undefined): EntityVisual {
  return ENTITY_VISUALS[type as EntityType] ?? ENTITY_VISUALS.npc;
}

const CATEGORY_LINE_DASH: Record<RelationshipCategory, number[]> = {
  positive: [],
  negative: [6, 3],
  professional: [10, 3, 2, 3],
  familial: [2, 2],
  membership: [14, 4],
  neutral: [1, 4],
};

export function getCategoryLineDash(category: RelationshipCategory): number[] {
  return CATEGORY_LINE_DASH[category] ?? [];
}

export const CATEGORY_LABELS: Record<RelationshipCategory, string> = {
  positive: 'Positive',
  negative: 'Negative',
  professional: 'Professional',
  familial: 'Familial',
  membership: 'Membership',
  neutral: 'Neutral',
};
