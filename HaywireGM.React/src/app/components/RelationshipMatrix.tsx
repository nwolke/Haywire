import { useMemo, useState } from 'react';
import type { EntityKey, GraphModel, GraphNodeModel } from '@/types/visualization';
import { getEntityVisual } from '@/domain/entityVisuals';
import { describeEdge } from '@/domain/graphViewModel';
import { getRelationshipColor } from '@/domain/relationshipMetadata';
import { Button } from '@/app/components/ui/button';

/** Bounded rendering keeps the grid responsive on large campaigns (Story 5.1). */
export const MATRIX_MAX_ENTITIES = 40;

type GroupBy = 'type' | 'organization';

interface RelationshipMatrixProps {
  model: GraphModel;
  selectedKey?: EntityKey | null;
  onSelect: (node: GraphNodeModel) => void;
}

const TYPE_ORDER = { organization: 0, pc: 1, npc: 2 } as const;

export function sortMatrixNodes(model: GraphModel, groupBy: GroupBy): GraphNodeModel[] {
  const firstOrg = (node: GraphNodeModel) => {
    const membership = node.memberships[0];
    return membership ? `${membership.organization.entityType}:${membership.organization.id}` : '~';
  };
  return [...model.nodes].sort((a, b) => {
    if (groupBy === 'organization') {
      const byOrg = (a.ref.entityType === 'organization' ? a.key : firstOrg(a))
        .localeCompare(b.ref.entityType === 'organization' ? b.key : firstOrg(b));
      if (byOrg !== 0) return byOrg;
    }
    const byType = TYPE_ORDER[a.ref.entityType] - TYPE_ORDER[b.ref.entityType];
    return byType !== 0 ? byType : a.name.localeCompare(b.name);
  });
}

export function RelationshipMatrix({ model, selectedKey, onSelect }: RelationshipMatrixProps) {
  const [groupBy, setGroupBy] = useState<GroupBy>('type');
  const [activeCell, setActiveCell] = useState<string | null>(null);

  const sorted = useMemo(() => sortMatrixNodes(model, groupBy), [model, groupBy]);
  const nodes = useMemo(() => {
    const limited = sorted.slice(0, MATRIX_MAX_ENTITIES);
    const selected = selectedKey ? sorted.find(n => n.key === selectedKey) : undefined;
    return selected && !limited.includes(selected) ? [...limited.slice(0, -1), selected] : limited;
  }, [sorted, selectedKey]);
  const nameByKey = useMemo(() => new Map(model.nodes.map(n => [n.key as string, n.name])), [model.nodes]);

  const edgeByPair = useMemo(() => {
    const map = new Map<string, GraphModel['edges'][number]>();
    model.edges.forEach(edge => {
      map.set(`${edge.source}|${edge.target}`, edge);
      map.set(`${edge.target}|${edge.source}`, edge);
    });
    return map;
  }, [model.edges]);

  const orgNameByKey = nameByKey;
  const badge = (node: GraphNodeModel) => node.memberships
    .map(m => `${orgNameByKey.get(`${m.organization.entityType}:${m.organization.id}`) ?? 'Org'}${m.source === 'inferred' ? ' (inferred)' : ''}`)
    .join(', ');

  const active = activeCell ? edgeByPair.get(activeCell) : undefined;
  const nodeByKey = new Map(model.nodes.map(n => [n.key as string, n]));

  return (
    <div className="h-full flex flex-col gap-2 min-h-0">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>Group by:</span>
        <Button size="sm" variant={groupBy === 'type' ? 'default' : 'outline'} className="h-6 text-xs" onClick={() => setGroupBy('type')}>Type</Button>
        <Button size="sm" variant={groupBy === 'organization' ? 'default' : 'outline'} className="h-6 text-xs" onClick={() => setGroupBy('organization')}>Organization</Button>
        {sorted.length > nodes.length && (
          <span role="status">Showing {nodes.length} of {sorted.length} entities. Use filters to narrow down.</span>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-auto border border-primary/20 rounded-xl bg-card/40">
        <table className="text-xs border-collapse" aria-label="Relationship matrix">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 bg-card p-1" />
              {nodes.map(col => (
                <th key={col.key} scope="col" className="sticky top-0 z-10 bg-card p-1 font-medium align-bottom" title={badge(col) || col.name}>
                  <button type="button" onClick={() => onSelect(col)} className="[writing-mode:vertical-rl] rotate-180 whitespace-nowrap hover:text-primary" style={{ color: getEntityVisual(col.ref.entityType).labelColor }}>
                    {col.name}{col.memberships.length > 0 ? ` ▪${col.memberships.length}` : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nodes.map(row => (
              <tr key={row.key}>
                <th scope="row" className="sticky left-0 z-10 bg-card p-1 text-left font-medium whitespace-nowrap" title={badge(row) || row.name}>
                  <button type="button" onClick={() => onSelect(row)} className={`hover:text-primary ${row.key === selectedKey ? 'underline' : ''}`} style={{ color: getEntityVisual(row.ref.entityType).labelColor }}>
                    {row.name}{row.memberships.length > 0 ? ` ▪${row.memberships.length}` : ''}
                  </button>
                </th>
                {nodes.map(col => {
                  if (row.key === col.key) return <td key={col.key} className="bg-muted/30 w-7 h-7" />;
                  const edge = edgeByPair.get(`${row.key}|${col.key}`);
                  const cellKey = `${row.key}|${col.key}`;
                  return (
                    <td key={col.key} className="border border-primary/10 w-7 h-7 text-center p-0">
                      {edge && (
                        <button
                          type="button"
                          onClick={() => setActiveCell(cellKey)}
                          aria-label={`${row.name} and ${col.name}: ${edge.relationships.length} relationship${edge.relationships.length === 1 ? '' : 's'}`}
                          className={`w-full h-full font-semibold text-white ${activeCell === cellKey ? 'ring-2 ring-white' : ''}`}
                          style={{ backgroundColor: getRelationshipColor(edge.relationships[0].type) }}
                        >
                          {edge.relationships.length}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {active && activeCell && (
        <div className="border border-primary/30 rounded-xl p-3 bg-card/60 text-sm" role="region" aria-label="Selected relationship details">
          <div className="font-semibold mb-1">
            {nameByKey.get(active.source)} ↔ {nameByKey.get(active.target)}
          </div>
          <ul className="list-disc ml-5 text-muted-foreground">
            {describeEdge(active).map(line => <li key={line}>{line}</li>)}
          </ul>
          <div className="flex gap-2 mt-2">
            {[active.source, active.target].map(key => {
              const node = nodeByKey.get(key);
              return node ? <Button key={key} size="sm" variant="outline" onClick={() => onSelect(node)}>Go to {node.name}</Button> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
