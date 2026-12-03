import { describe, expect, it } from 'vitest';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import type { EntityKey } from '@/types/visualization';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { buildGraphViewModel } from '@/domain/graphViewModel';

const rel = (id: number, a: [Relationship['entityType1'], number], b: [Relationship['entityType2'], number], type: string, extra: Partial<Relationship> = {}): Relationship => ({
  id, entityType1: a[0], npcId1: a[1], entityType2: b[0], npcId2: b[1], type, attitudeScore: 0, ...extra,
} as Relationship);

const entities: EntityItem[] = [
  { id: 1, name: 'Aldric', entityType: 'npc' },
  { id: 2, name: 'Brea', entityType: 'npc' },
  { id: 3, name: 'Cass', entityType: 'pc' },
  { id: 1, name: 'Guild', entityType: 'organization' },
  { id: 2, name: 'Order', entityType: 'organization' },
];

const build = (relationships: Relationship[], collapsed: string[] = [], pinned: EntityKey[] = []) =>
  buildGraphViewModel({ entities, relationships, filters: createDefaultFilterCriteria(), collapsedOrganizations: collapsed, pinned });

describe('buildGraphViewModel', () => {
  it('keeps same numeric ids of different entity types distinct', () => {
    const model = build([rel(1, ['npc', 1], ['organization', 1], 'member')]);
    expect(model.nodes.map(n => n.key).sort()).toEqual(['npc:1', 'npc:2', 'organization:1', 'organization:2', 'pc:3']);
  });

  it('turns membership into badges and clusters, not edges', () => {
    const model = build([rel(1, ['npc', 1], ['organization', 1], 'member'), rel(2, ['npc', 1], ['npc', 2], 'ally')]);
    expect(model.edges).toHaveLength(1);
    expect(model.nodes.find(n => n.key === 'npc:1')?.memberships).toHaveLength(1);
    expect(model.clusters).toHaveLength(1);
    expect(model.clusters[0].memberKeys).toEqual(['npc:1']);
  });

  it('prefers explicit over inferred membership for the same pair', () => {
    const model = build([
      rel(1, ['npc', 1], ['organization', 1], 'member', { isDerived: true }),
      rel(2, ['npc', 1], ['organization', 1], 'member'),
    ]);
    expect(model.memberships).toHaveLength(1);
    expect(model.memberships[0].source).toBe('explicit');
  });

  it('stacks parallel relationships into one edge', () => {
    const model = build([rel(1, ['npc', 1], ['npc', 2], 'ally', { attitudeScore: 1 }), rel(2, ['npc', 2], ['npc', 1], 'rival', { attitudeScore: -2 })]);
    expect(model.edges).toHaveLength(1);
    expect(model.edges[0].relationships).toHaveLength(2);
    expect(model.edges[0].attitudeScore).toBe(-2);
  });

  it('collapses an organization, hides members, and reroutes edges as summaries', () => {
    const model = build([
      rel(1, ['npc', 1], ['organization', 1], 'member'),
      rel(2, ['npc', 2], ['organization', 1], 'member'),
      rel(3, ['npc', 1], ['npc', 2], 'ally'),
      rel(4, ['npc', 1], ['pc', 3], 'friend'),
    ], ['organization:1']);
    expect(model.nodes.map(n => n.key)).not.toContain('npc:1');
    const org = model.nodes.find(n => n.key === 'organization:1')!;
    expect(org.collapsed).toBe(true);
    expect(org.memberCount).toBe(2);
    expect(org.visibleMemberCount).toBe(0);
    expect(model.edges).toHaveLength(1);
    expect(model.edges[0]).toMatchObject({ source: 'organization:1', target: 'pc:3', summarized: true });
    expect(model.clusters).toHaveLength(0);
  });

  it('only hides a multi-org member when all its organizations are collapsed', () => {
    const rels = [rel(1, ['npc', 1], ['organization', 1], 'member'), rel(2, ['npc', 1], ['organization', 2], 'member')];
    expect(build(rels, ['organization:1']).nodes.map(n => n.key)).toContain('npc:1');
    expect(build(rels, ['organization:1', 'organization:2']).nodes.map(n => n.key)).not.toContain('npc:1');
  });

  it('never hides pinned (selected) entities on collapse', () => {
    const model = build([rel(1, ['npc', 1], ['organization', 1], 'member')], ['organization:1'], ['npc:1']);
    expect(model.nodes.map(n => n.key)).toContain('npc:1');
  });

  it('ignores dangling endpoints', () => {
    expect(build([rel(1, ['npc', 99], ['npc', 1], 'ally')]).edges).toHaveLength(0);
  });
});
