import type { EntityKey, GraphEdgeModel, GraphModel, ZoomTier } from '@/types/visualization';

/**
 * Semantic zoom tiers (Story 4.1). Thresholds and visibility rules live
 * here so they can be unit tested independently of the canvas.
 *
 * - overview:   PCs, organizations (incl. collapsed groups) and the edges between them.
 * - mid-detail: adds NPCs that have at least one connection.
 * - detail:     everything permitted by filters, with badges and stacked-edge detail.
 */
export const OVERVIEW_MAX_SCALE = 0.6;
export const MID_DETAIL_MAX_SCALE = 1;

export function getZoomTier(scale: number): ZoomTier {
  if (!Number.isFinite(scale) || scale >= MID_DETAIL_MAX_SCALE) return 'detail';
  return scale < OVERVIEW_MAX_SCALE ? 'overview' : 'mid-detail';
}

export const ZOOM_TIER_LABELS: Record<ZoomTier, string> = {
  overview: 'Overview',
  'mid-detail': 'Mid-detail',
  detail: 'Detail',
};

export interface TierRenderRules {
  showBadges: boolean;
  showClusterHeaders: boolean;
  showEdgeDetail: boolean;
}

export function getTierRenderRules(tier: ZoomTier): TierRenderRules {
  return {
    showBadges: tier === 'detail',
    showClusterHeaders: tier !== 'overview',
    showEdgeDetail: tier === 'detail',
  };
}

/** Node keys visible at a tier. `pinned` keys (e.g. the selection) are always visible. */
export function selectTierVisibleKeys(
  model: GraphModel,
  tier: ZoomTier,
  pinned: ReadonlySet<EntityKey> = new Set(),
): Set<EntityKey> {
  const visible = new Set<EntityKey>();
  if (tier === 'detail') {
    model.nodes.forEach(node => visible.add(node.key));
    return visible;
  }

  const connected = new Set<EntityKey>();
  model.edges.forEach(edge => {
    connected.add(edge.source);
    connected.add(edge.target);
  });
  model.memberships.forEach(membership => {
    connected.add(`${membership.member.entityType}:${membership.member.id}` as EntityKey);
    connected.add(`${membership.organization.entityType}:${membership.organization.id}` as EntityKey);
  });

  for (const node of model.nodes) {
    const type = node.ref.entityType;
    if (type === 'pc' || type === 'organization') visible.add(node.key);
    else if (tier === 'mid-detail' && connected.has(node.key)) visible.add(node.key);
  }
  pinned.forEach(key => {
    if (model.nodes.some(node => node.key === key)) visible.add(key);
  });
  return visible;
}

/** The entity, its directly connected entities, and its organization affiliations (1-hop neighbourhood, Story 4.2). */
export function selectNeighborhoodKeys(model: GraphModel, key: EntityKey): Set<EntityKey> {
  const keys = new Set<EntityKey>([key]);
  model.edges.forEach(edge => {
    if (edge.source === key) keys.add(edge.target);
    if (edge.target === key) keys.add(edge.source);
  });
  model.memberships.forEach(membership => {
    const memberKey = `${membership.member.entityType}:${membership.member.id}` as EntityKey;
    const orgKey = `${membership.organization.entityType}:${membership.organization.id}` as EntityKey;
    if (memberKey === key) keys.add(orgKey);
    if (orgKey === key) keys.add(memberKey);
  });
  return keys;
}

export function isEdgeVisible(edge: GraphEdgeModel, visibleKeys: ReadonlySet<EntityKey>): boolean {
  return visibleKeys.has(edge.source) && visibleKeys.has(edge.target);
}
