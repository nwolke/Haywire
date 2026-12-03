import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { buildGraphViewModel } from '@/domain/graphViewModel';
import { RelationshipMatrix } from '@/app/components/RelationshipMatrix';
import { OrganizationHierarchy, buildHierarchy } from '@/app/components/OrganizationHierarchy';
import { describeGraph } from '@/app/components/GraphTextSummary';

const entities: EntityItem[] = [
  { id: 1, name: 'Aldric', entityType: 'npc' },
  { id: 2, name: 'Brea', entityType: 'npc' },
  { id: 3, name: 'Loner', entityType: 'pc' },
  { id: 1, name: 'Guild', entityType: 'organization' },
  { id: 2, name: 'Order', entityType: 'organization' },
];
const relationships = [
  { id: 1, entityType1: 'npc', npcId1: 1, entityType2: 'npc', npcId2: 2, type: 'ally', attitudeScore: 1 },
  { id: 2, entityType1: 'npc', npcId1: 1, entityType2: 'organization', npcId2: 1, type: 'member', attitudeScore: 0 },
  { id: 3, entityType1: 'npc', npcId1: 1, entityType2: 'organization', npcId2: 2, type: 'member', attitudeScore: 0, isDerived: true },
] as Relationship[];
const model = buildGraphViewModel({ entities, relationships, filters: createDefaultFilterCriteria() });

describe('OrganizationHierarchy', () => {
  it('lists multi-org members under each org and unaffiliated under Unassigned', () => {
    const { groups, unassigned } = buildHierarchy(model);
    expect(groups.map(g => g.members.map(m => m.node.name))).toEqual([['Aldric'], ['Aldric']]);
    expect(groups[1].members[0].source).toBe('inferred');
    expect(unassigned.map(n => n.name).sort()).toEqual(['Brea', 'Loner']);
  });

  it('selects an item and toggles collapse', async () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();
    render(<OrganizationHierarchy model={model} collapsedOrganizations={[]} onSelect={onSelect} onToggleOrganization={onToggle} />);
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Guild' }));
    expect(onToggle).toHaveBeenCalledWith({ entityType: 'organization', id: 1 });
    await userEvent.click(screen.getAllByText('Brea')[0]);
    expect(onSelect).toHaveBeenCalled();
  });

  it('uses disclosure buttons and list semantics instead of incomplete tree roles', () => {
    render(<OrganizationHierarchy model={model} collapsedOrganizations={[]} onSelect={vi.fn()} onToggleOrganization={vi.fn()} />);
    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.getByRole('button', { name: 'Collapse Guild' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('list', { name: 'Organization hierarchy' })).toBeTruthy();
  });
});

describe('RelationshipMatrix', () => {
  it('shows aggregated cells and underlying relationships on click', async () => {
    const onSelect = vi.fn();
    render(<RelationshipMatrix model={model} onSelect={onSelect} />);
    await userEvent.click(screen.getAllByRole('button', { name: /Aldric and Brea: 1 relationship/ })[0]);
    expect(screen.getByRole('region', { name: /relationship details/i })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Brea' }));
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('describeGraph', () => {
  it('summarizes counts and selection', () => {
    const text = describeGraph(model, 'npc:1');
    expect(text).toContain('5 entities');
    expect(text).toContain('Selected: Aldric');
  });
});
