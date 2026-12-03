import { describe, expect, it } from 'vitest';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { buildGraphViewModel } from '@/domain/graphViewModel';
import { getRelationshipColor } from '@/domain/relationshipMetadata';
import { createGraphAdapter } from '@/app/components/graph/graphAdapter';

const entities: EntityItem[] = [
  { id: 1, name: 'A', entityType: 'npc' },
  { id: 2, name: 'B', entityType: 'pc' },
];

const model = (relationships: Relationship[], nodes: EntityItem[] = entities) =>
  buildGraphViewModel({ entities: nodes, relationships, filters: createDefaultFilterCriteria() });

const relationship = (type: string, description: string): Relationship => ({
  id: 1,
  entityType1: 'npc',
  npcId1: 1,
  entityType2: 'pc',
  npcId2: 2,
  type,
  description,
  attitudeScore: 0,
} as Relationship);

describe('createGraphAdapter', () => {
  it('refreshes cached link metadata and styling without replacing graph data', () => {
    const adapter = createGraphAdapter();
    const initial = adapter.toGraphData(model([relationship('ally', 'Old description')]));
    const link = initial.links[0];
    const updated = adapter.toGraphData(model([relationship('enemy', 'New description')]));

    expect(updated).toBe(initial);
    expect(updated.links[0]).toBe(link);
    expect(link.edge.relationships[0]).toMatchObject({ type: 'enemy', description: 'New description' });
    expect(link.style.lines[0].color).toBe(getRelationshipColor('enemy'));
  });

  it('retains cached positions while keys are temporarily hidden and prunes deleted entities', () => {
    const adapter = createGraphAdapter();
    const allKeys = ['npc:1', 'pc:2'];
    const initial = adapter.toGraphData(model([]), allKeys);
    const originalB = initial.nodes.find(node => node.id === 'pc:2')!;
    originalB.x = 42;
    const onlyA = adapter.toGraphData(model([], [entities[0]]), allKeys);
    expect(onlyA.nodes).toHaveLength(1);

    const restored = adapter.toGraphData(model([]), allKeys);
    expect(restored.nodes.find(node => node.id === 'pc:2')).toBe(originalB);
    expect(restored.nodes.find(node => node.id === 'pc:2')?.x).toBe(42);

    const hiddenAfterModelChange = adapter.toGraphData(model([], [entities[0]]), allKeys);
    const sameVisibleStructure = adapter.toGraphData(model([], [entities[0]]), ['npc:1']);
    expect(sameVisibleStructure).toBe(hiddenAfterModelChange);
    const afterDeletion = adapter.toGraphData(model([]), allKeys);
    expect(afterDeletion.nodes.find(node => node.id === 'pc:2')).not.toBe(originalB);
    expect(afterDeletion.nodes.find(node => node.id === 'pc:2')?.x).toBeUndefined();
  });
});
