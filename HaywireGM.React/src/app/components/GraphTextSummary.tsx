import type { GraphModel } from '@/types/visualization';

/** Accessible text alternative to the canvas (Story 4.3). */
export function describeGraph(model: GraphModel, selectedKey?: string | null): string {
  const counts = { npc: 0, pc: 0, organization: 0 };
  model.nodes.forEach(n => { counts[n.ref.entityType] += 1; });
  const parts = [
    `${model.nodes.length} entities (${counts.npc} NPCs, ${counts.pc} PCs, ${counts.organization} organizations)`,
    `${model.edges.length} connections`,
    `${model.memberships.length} memberships`,
  ];
  let text = parts.join(', ') + '.';
  const selected = selectedKey ? model.nodes.find(n => n.key === selectedKey) : undefined;
  if (selected) {
    const connections = model.edges.filter(e => e.source === selected.key || e.target === selected.key).length;
    text += ` Selected: ${selected.name}, ${connections} connection${connections === 1 ? '' : 's'}, ${selected.memberships.length} membership${selected.memberships.length === 1 ? '' : 's'}.`;
  }
  return text;
}

export function GraphTextSummary({ model, selectedKey }: { model: GraphModel; selectedKey?: string | null }) {
  return <p className="sr-only" role="status" aria-live="polite">{describeGraph(model, selectedKey)}</p>;
}
