import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EntityGraph } from '@/app/components/EntityGraph';
import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import { buildGraphViewModel } from '@/domain/graphViewModel';
import { createDefaultFilterCriteria } from '@/types/visualization';
import { nodeTooltip } from '@/app/components/graph/graphTooltips';

const forceMocks = vi.hoisted(() => {
  const chargeStrength = vi.fn();
  const linkDistance = vi.fn();
  const linkStrength = vi.fn();
  const graphProps = vi.fn();
  const d3Force = vi.fn((force: string) => {
    if (force === 'charge') {
      return { strength: chargeStrength };
    }

    return {
      distance: (value: number) => {
        linkDistance(value);
        return { strength: linkStrength };
      },
    };
  });

  return { d3Force, chargeStrength, linkDistance, linkStrength, graphProps };
});

vi.mock('react-force-graph-2d', async () => {
  const ReactModule = await import('react');

  return {
    default: ReactModule.forwardRef((_props: any, ref: any) => {
      forceMocks.graphProps(_props);
      ReactModule.useImperativeHandle(ref, () => ({ d3Force: forceMocks.d3Force }));
      return ReactModule.createElement('div', { 'data-testid': 'force-graph' });
    }),
  };
});

const rel = (id: number, a: [Relationship['entityType1'], number], b: [Relationship['entityType2'], number], type = 'ally', extra: Partial<Relationship> = {}): Relationship => ({
  id, entityType1: a[0], npcId1: a[1], entityType2: b[0], npcId2: b[1], type, attitudeScore: 2, ...extra,
} as Relationship);

const buildModel = (entities: EntityItem[], relationships: Relationship[]) =>
  buildGraphViewModel({ entities, relationships, filters: createDefaultFilterCriteria() });

describe('EntityGraph', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses expanded defaults for node spacing and link elasticity', async () => {
    const model = buildModel(
      [
        { id: 1, name: 'Aldric', entityType: 'npc', lineage: 'Human', class: 'Knight' },
        { id: 2, name: 'Sylvara', entityType: 'pc', description: 'Wizard' },
      ],
      [rel(1, ['npc', 1], ['pc', 2])],
    );
    render(<EntityGraph model={model} width={500} height={400} />);
    await waitFor(() => {
      expect(forceMocks.chargeStrength).toHaveBeenCalledWith(-600);
      expect(forceMocks.linkDistance).toHaveBeenCalledWith(200);
      expect(forceMocks.linkStrength).toHaveBeenCalledWith(0.2);
    });
  });

  it('renders entities even when there are no relationships', () => {
    render(<EntityGraph model={buildModel([{ id: 1, name: 'Aldric', entityType: 'npc' }], [])} />);
    const props = forceMocks.graphProps.mock.calls.at(-1)?.[0];
    expect(props.graphData.nodes).toHaveLength(1);
    expect(props.graphData.links).toHaveLength(0);
  });

  it('does not create force edges for membership and uses blue organization tooltips', () => {
    const model = buildModel(
      [{ id: 1, name: 'Aldric', entityType: 'npc' }, { id: 7, name: 'Azure Accord', entityType: 'organization' }],
      [rel(3, ['npc', 1], ['organization', 7], 'member', { isDerived: true })],
    );
    render(<EntityGraph model={model} />);
    const props = forceMocks.graphProps.mock.calls.at(-1)?.[0];
    expect(props.graphData.links).toHaveLength(0);
    const org = props.graphData.nodes.find((n: any) => n.id === 'organization:7');
    expect(nodeTooltip(org)).toContain('#3b82f6');
    expect(nodeTooltip(org)).toContain('Azure Accord');
  });

  it('escapes HTML in tooltips', () => {
    const model = buildModel([{ id: 1, name: '<img src=x>', entityType: 'npc' }], []);
    expect(nodeTooltip({ model: model.nodes[0] })).not.toContain('<img');
  });

  it('keeps the same graph data object when unrelated props change', () => {
    const model = buildModel([{ id: 1, name: 'A', entityType: 'npc' }, { id: 2, name: 'B', entityType: 'pc' }], [rel(1, ['npc', 1], ['pc', 2])]);
    const { rerender } = render(<EntityGraph model={model} width={500} />);
    const first = forceMocks.graphProps.mock.calls.at(-1)?.[0].graphData;
    rerender(<EntityGraph model={{ ...model }} width={600} selectedKey="npc:1" />);
    expect(forceMocks.graphProps.mock.calls.at(-1)?.[0].graphData).toBe(first);
  });

  it('shows navigation controls and a zoom tier indicator', () => {
    const model = buildModel([{ id: 1, name: 'A', entityType: 'npc' }], []);
    render(<EntityGraph model={model} zoomTier="overview" />);
    expect(screen.getByRole('button', { name: /fit to view/i })).toBeTruthy();
    expect(screen.getByText(/Zoom: Overview/)).toBeTruthy();
  });

  it('keeps a newly selected entity visible when neighborhood focus still targets another entity', () => {
    const model = buildModel(
      [
        { id: 1, name: 'Focused', entityType: 'npc' },
        { id: 2, name: 'Selected', entityType: 'npc' },
        { id: 3, name: 'Neighbor', entityType: 'pc' },
      ],
      [rel(1, ['npc', 1], ['pc', 3])],
    );
    const { rerender } = render(<EntityGraph model={model} selectedKey="npc:1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Isolate neighborhood of selected entity' }));
    rerender(<EntityGraph model={model} selectedKey="npc:2" />);
    const props = forceMocks.graphProps.mock.calls[forceMocks.graphProps.mock.calls.length - 1]?.[0];
    const selected = props.graphData.nodes.find((node: any) => node.id === 'npc:2');
    expect(props.nodeVisibility(selected)).toBe(true);
  });
});
