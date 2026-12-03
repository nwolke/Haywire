import { describe, expect, it } from 'vitest';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { countActiveFilters, filterCampaignData } from '@/domain/visualizationFilters';

const entities: EntityItem[] = [
  { id: 1, name: 'Aldric', entityType: 'npc' },
  { id: 2, name: 'Brea', entityType: 'npc' },
  { id: 3, name: 'Cass', entityType: 'pc' },
  { id: 4, name: 'Guild', entityType: 'organization' },
  { id: 5, name: 'Loner', entityType: 'npc' },
];

const rel = (id: number, a: [Relationship['entityType1'], number], b: [Relationship['entityType2'], number], type: string, extra: Partial<Relationship> = {}): Relationship => ({
  id, entityType1: a[0], npcId1: a[1], entityType2: b[0], npcId2: b[1], type, attitudeScore: 0, ...extra,
} as Relationship);

const relationships: Relationship[] = [
  rel(10, ['npc', 1], ['npc', 2], 'ally'),
  rel(11, ['pc', 3], ['npc', 1], 'enemy'),
  rel(12, ['npc', 2], ['organization', 4], 'member', { isDerived: true }),
];

describe('filterCampaignData', () => {
  it('keeps everything with default criteria', () => {
    const result = filterCampaignData(entities, relationships, createDefaultFilterCriteria());
    expect(result.entities).toHaveLength(5);
    expect(result.relationships).toHaveLength(3);
    expect(result.emptyReason).toBeNull();
  });

  it('shows entities even when there are no relationships', () => {
    const result = filterCampaignData(entities, [], createDefaultFilterCriteria());
    expect(result.entities).toHaveLength(5);
    expect(result.emptyReason).toBeNull();
  });

  it('filters by entity type and drops dangling relationships', () => {
    const criteria = { ...createDefaultFilterCriteria(), entityTypes: ['npc' as const] };
    const result = filterCampaignData(entities, relationships, criteria);
    expect(result.entities.every(e => e.entityType === 'npc')).toBe(true);
    expect(result.relationships.map(r => r.id)).toEqual([10]);
  });

  it('filters by relationship type and category', () => {
    const byType = filterCampaignData(entities, relationships, { ...createDefaultFilterCriteria(), relationshipTypes: ['enemy'] });
    expect(byType.relationships.map(r => r.id)).toEqual([11]);
    const byCategory = filterCampaignData(entities, relationships, { ...createDefaultFilterCriteria(), categories: ['positive'] });
    expect(byCategory.relationships.map(r => r.id)).toEqual([10]);
  });

  it('hides inferred memberships when requested', () => {
    const result = filterCampaignData(entities, relationships, { ...createDefaultFilterCriteria(), includeInferredMemberships: false });
    expect(result.relationships.map(r => r.id)).toEqual([10, 11]);
  });

  it('applies PC perspective: PCs plus their neighbours', () => {
    const result = filterCampaignData(entities, relationships, { ...createDefaultFilterCriteria(), perspective: 'pc' });
    expect(result.entities.map(e => e.id).sort()).toEqual([1, 3]);
    expect(result.relationships.map(r => r.id)).toEqual([11]);
  });

  it('removes isolated entities when requested', () => {
    const result = filterCampaignData(entities, relationships, { ...createDefaultFilterCriteria(), includeIsolatedEntities: false });
    expect(result.entities.map(e => e.id)).not.toContain(5);
  });

  it('reports filtered-empty vs no-entities', () => {
    expect(filterCampaignData(entities, relationships, createDefaultFilterCriteria(), 'zzz').emptyReason).toBe('filtered-empty');
    expect(filterCampaignData([], [], createDefaultFilterCriteria()).emptyReason).toBe('no-entities');
  });
});

describe('countActiveFilters', () => {
  it('is zero for defaults and counts each changed group', () => {
    expect(countActiveFilters(createDefaultFilterCriteria())).toBe(0);
    expect(countActiveFilters({ ...createDefaultFilterCriteria(), perspective: 'pc', categories: ['positive'] })).toBe(2);
  });
});
