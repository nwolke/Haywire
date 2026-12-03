import { describe, expect, it } from 'vitest';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { buildGraphViewModel } from '@/domain/graphViewModel';
import { getTierRenderRules, getZoomTier, selectNeighborhoodKeys, selectTierVisibleKeys } from '@/domain/zoomTiers';
import { getEdgeStyle } from '@/domain/edgeStyles';
import { computeClusterBounds } from '@/domain/graphGeometry';
import { getCategoryLineDash } from '@/domain/entityVisuals';

const entities: EntityItem[] = [
  { id: 1, name: 'Connected', entityType: 'npc' },
  { id: 2, name: 'Alone', entityType: 'npc' },
  { id: 3, name: 'Hero', entityType: 'pc' },
  { id: 4, name: 'Guild', entityType: 'organization' },
];
const relationships = [
  { id: 1, entityType1: 'npc', npcId1: 1, entityType2: 'pc', npcId2: 3, type: 'ally', attitudeScore: 1 },
] as Relationship[];
const model = buildGraphViewModel({ entities, relationships, filters: createDefaultFilterCriteria() });

describe('zoom tiers', () => {
  it('maps scale to tiers', () => {
    expect(getZoomTier(0.3)).toBe('overview');
    expect(getZoomTier(0.8)).toBe('mid-detail');
    expect(getZoomTier(1.5)).toBe('detail');
  });

  it('overview shows PCs and organizations only; mid-detail adds connected NPCs; detail shows all', () => {
    expect([...selectTierVisibleKeys(model, 'overview')].sort()).toEqual(['organization:4', 'pc:3']);
    expect([...selectTierVisibleKeys(model, 'mid-detail')].sort()).toEqual(['npc:1', 'organization:4', 'pc:3']);
    expect(selectTierVisibleKeys(model, 'detail').size).toBe(4);
  });

  it('keeps pinned selection visible at any tier', () => {
    expect(selectTierVisibleKeys(model, 'overview', new Set(['npc:2'])).has('npc:2')).toBe(true);
  });

  it('counts membership endpoints as connected at mid-detail zoom', () => {
    const membershipModel = buildGraphViewModel({
      entities: [
        { id: 7, name: 'Member', entityType: 'npc' },
        { id: 8, name: 'Guild', entityType: 'organization' },
      ],
      relationships: [{
        id: 2, entityType1: 'npc', npcId1: 7, entityType2: 'organization', npcId2: 8, type: 'member', attitudeScore: 0,
      } as Relationship],
      filters: createDefaultFilterCriteria(),
    });
    expect(membershipModel.edges).toHaveLength(0);
    expect(selectTierVisibleKeys(membershipModel, 'mid-detail').has('npc:7')).toBe(true);
  });

  it('badges and edge detail only at detail tier', () => {
    expect(getTierRenderRules('overview').showBadges).toBe(false);
    expect(getTierRenderRules('detail').showEdgeDetail).toBe(true);
  });

  it('neighborhood contains the entity and direct connections only', () => {
    expect([...selectNeighborhoodKeys(model, 'npc:1')].sort()).toEqual(['npc:1', 'pc:3']);
  });
});

describe('visual encodings', () => {
  it('stacked edges render one line per distinct type with negative override', () => {
    const style = getEdgeStyle({
      attitudeScore: -4,
      relationships: [
        { relationshipId: 1, type: 'ally', category: 'positive', attitudeScore: 1 },
        { relationshipId: 2, type: 'enemy', category: 'negative', attitudeScore: -4 },
        { relationshipId: 3, type: 'enemy', category: 'negative', attitudeScore: -1 },
      ],
    });
    expect(style.lines).toHaveLength(2);
    expect(style.lines.every(l => l.color === '#ef4444')).toBe(true);
    expect(style.width).toBe(3.5);
  });

  it('uses distinct line patterns beyond color', () => {
    expect(getCategoryLineDash('positive')).not.toEqual(getCategoryLineDash('negative'));
  });

  it('computes cluster bounds and ignores non-finite points', () => {
    expect(computeClusterBounds([{ x: 0, y: 0 }, { x: 10, y: 20 }, { x: NaN, y: 1 }], 5)).toEqual({ x: -5, y: -5, width: 20, height: 30 });
    expect(computeClusterBounds([], 5)).toBeNull();
    expect(computeClusterBounds([{ x: 0, y: 0 }, { x: 10, y: 20 }], 5, [{ x: 4, y: 4 }])).toBeNull();
  });
});
