import type { Relationship } from '@/types/npc';
import type { EntityItem } from '@/types/entity';
import type { RelationshipFilterCriteria } from '@/types/visualization';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { getRelationshipCategory } from '@/domain/relationshipMetadata';

/**
 * Pure filter pipeline for the campaign visualization (Story 2.2 / 2.3).
 * Operates on the raw entity/relationship shapes the graph consumes today.
 */

export type FilterEmptyReason = 'no-entities' | 'filtered-empty' | null;

export interface FilteredCampaignData {
  entities: EntityItem[];
  relationships: Relationship[];
  /** `no-entities`: campaign has nothing yet. `filtered-empty`: entities exist but filters hide them all. */
  emptyReason: FilterEmptyReason;
}

const entityKey = (type: string, id: number) => `${type}-${id}`;

export function filterCampaignData(
  entities: EntityItem[],
  relationships: Relationship[],
  criteria: RelationshipFilterCriteria,
  search = '',
): FilteredCampaignData {
  const term = search.trim().toLowerCase();

  let visible = entities.filter(entity => {
    if (!criteria.entityTypes.includes(entity.entityType)) return false;
    return !term || entity.name.toLowerCase().includes(term);
  });
  const visibleKeys = new Set(visible.map(e => entityKey(e.entityType, e.id)));

  const kept = relationships.filter(rel => {
    if (rel.isDerived && !criteria.includeInferredMemberships) return false;
    if (criteria.relationshipTypes.length > 0 && !criteria.relationshipTypes.includes(rel.type)) return false;
    if (criteria.categories.length > 0 && !criteria.categories.includes(getRelationshipCategory(rel.type))) return false;
    return (
      visibleKeys.has(entityKey(rel.entityType1, rel.npcId1)) &&
      visibleKeys.has(entityKey(rel.entityType2, rel.npcId2))
    );
  });

  let keptRelationships = kept;

  if (criteria.perspective !== 'all') {
    const focusType = criteria.perspective === 'pc' ? 'pc' : criteria.perspective === 'npc' ? 'npc' : 'organization';
    keptRelationships = kept.filter(rel => rel.entityType1 === focusType || rel.entityType2 === focusType);
    const allowed = new Set<string>();
    visible.forEach(e => {
      if (e.entityType === focusType) allowed.add(entityKey(e.entityType, e.id));
    });
    keptRelationships.forEach(rel => {
      allowed.add(entityKey(rel.entityType1, rel.npcId1));
      allowed.add(entityKey(rel.entityType2, rel.npcId2));
    });
    visible = visible.filter(e => allowed.has(entityKey(e.entityType, e.id)));
  }

  if (!criteria.includeIsolatedEntities) {
    const connected = new Set<string>();
    keptRelationships.forEach(rel => {
      connected.add(entityKey(rel.entityType1, rel.npcId1));
      connected.add(entityKey(rel.entityType2, rel.npcId2));
    });
    visible = visible.filter(e => connected.has(entityKey(e.entityType, e.id)));
  }

  const emptyReason: FilterEmptyReason =
    visible.length > 0 ? null : entities.length === 0 ? 'no-entities' : 'filtered-empty';

  return { entities: visible, relationships: keptRelationships, emptyReason };
}

const sameSet = <T,>(a: T[], b: T[]) => a.length === b.length && a.every(v => b.includes(v));

/** Human-readable list of the filters that differ from the defaults. */
export function describeActiveFilters(criteria: RelationshipFilterCriteria, search = ''): string[] {
  const defaults = createDefaultFilterCriteria();
  const active: string[] = [];
  if (!sameSet(criteria.entityTypes, defaults.entityTypes)) {
    active.push(`Entity types: ${criteria.entityTypes.length ? criteria.entityTypes.join(', ') : 'none'}`);
  }
  if (criteria.relationshipTypes.length > 0) {
    active.push(`Relationship types: ${criteria.relationshipTypes.join(', ')}`);
  }
  if (criteria.categories.length > 0) {
    active.push(`Categories: ${criteria.categories.join(', ')}`);
  }
  if (criteria.perspective !== defaults.perspective) {
    active.push(`Perspective: ${criteria.perspective}`);
  }
  if (!criteria.includeInferredMemberships) active.push('Inferred memberships hidden');
  if (!criteria.includeIsolatedEntities) active.push('Isolated entities hidden');
  if (search.trim()) active.push(`Search: "${search.trim()}"`);
  return active;
}

export function countActiveFilters(criteria: RelationshipFilterCriteria, search = ''): number {
  return describeActiveFilters(criteria, search).length;
}
