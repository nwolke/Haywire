import { useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { EntityKey, EntityRef, GraphModel, GraphNodeModel } from '@/types/visualization';
import { getEntityVisual } from '@/domain/entityVisuals';

interface OrganizationHierarchyProps {
  model: GraphModel;
  collapsedOrganizations: readonly string[];
  selectedKey?: EntityKey | null;
  onSelect: (node: GraphNodeModel) => void;
  onToggleOrganization: (organization: EntityRef) => void;
}

export interface HierarchyGroup {
  organization: GraphNodeModel;
  members: { node: GraphNodeModel; source: 'explicit' | 'inferred' }[];
}

/** Organizations as roots; members repeat under each organization; everyone else is "Unassigned" (Story 5.2). */
export function buildHierarchy(model: GraphModel): { groups: HierarchyGroup[]; unassigned: GraphNodeModel[] } {
  const nodeByKey = new Map(model.nodes.map(n => [n.key, n]));
  const groups = model.nodes
    .filter(n => n.ref.entityType === 'organization')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((organization): HierarchyGroup => ({
      organization,
      members: model.memberships
        .filter(m => `${m.organization.entityType}:${m.organization.id}` === organization.key)
        .map(m => ({ node: nodeByKey.get(`${m.member.entityType}:${m.member.id}` as EntityKey), source: m.source }))
        .filter((m): m is HierarchyGroup['members'][number] => m.node !== undefined)
        .sort((a, b) => a.node.name.localeCompare(b.node.name)),
    }));
  const assigned = new Set(model.memberships.map(m => `${m.member.entityType}:${m.member.id}`));
  const unassigned = model.nodes
    .filter(n => n.ref.entityType !== 'organization' && !assigned.has(n.key))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { groups, unassigned };
}

export function OrganizationHierarchy({ model, collapsedOrganizations, selectedKey, onSelect, onToggleOrganization }: OrganizationHierarchyProps) {
  const { groups, unassigned } = useMemo(() => buildHierarchy(model), [model]);

  const row = (node: GraphNodeModel, suffix?: string) => {
    const visual = getEntityVisual(node.ref.entityType);
    return (
      <button
        type="button"
        onClick={() => onSelect(node)}
        aria-current={node.key === selectedKey ? 'true' : undefined}
        className={`w-full text-left px-2 py-1 rounded-md text-sm hover:bg-primary/10 ${node.key === selectedKey ? 'bg-primary/20' : ''}`}
      >
        <span style={{ color: visual.labelColor }}>{node.name}</span>
        <span className="text-xs text-muted-foreground ml-2">{visual.label}{suffix ? ` · ${suffix}` : ''}</span>
      </button>
    );
  };

  return (
    <div className="h-full overflow-auto border border-primary/20 rounded-xl bg-card/40 p-3 space-y-2" role="tree" aria-label="Organization hierarchy">
      {groups.map(({ organization, members }) => {
        const collapsed = collapsedOrganizations.includes(organization.key);
        return (
          <div key={organization.key} role="treeitem" aria-expanded={!collapsed} aria-selected={organization.key === selectedKey}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleOrganization(organization.ref)}
                aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${organization.name}`}
                className="p-1 rounded hover:bg-primary/10"
              >
                {collapsed ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
              </button>
              <div className="flex-1">{row(organization, `${members.length} member${members.length === 1 ? '' : 's'}`)}</div>
            </div>
            {!collapsed && (
              <div className="ml-7 border-l border-primary/20 pl-2" role="group">
                {members.length === 0 && <p className="text-xs text-muted-foreground px-2 py-1">No members.</p>}
                {members.map(({ node, source }) => (
                  <div key={node.key} role="treeitem" aria-selected={node.key === selectedKey}>
                    {row(node, source === 'inferred' ? 'inferred from faction' : undefined)}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div role="treeitem" aria-expanded="true">
        <h4 className="text-xs font-semibold uppercase text-muted-foreground px-2 pt-2">Unassigned ({unassigned.length})</h4>
        <div role="group" className="ml-2">
          {unassigned.length === 0 && <p className="text-xs text-muted-foreground px-2 py-1">Everyone belongs to an organization.</p>}
          {unassigned.map(node => <div key={node.key} role="treeitem" aria-selected={node.key === selectedKey}>{row(node)}</div>)}
        </div>
      </div>
    </div>
  );
}
