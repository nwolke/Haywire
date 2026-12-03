import type { GraphLink, GraphNode } from './graphAdapter';
import { getEntityVisual } from '@/domain/entityVisuals';
import { describeEdge } from '@/domain/graphViewModel';

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const CARD_STYLE = 'background: linear-gradient(135deg, #1a1333 0%, #2d1b4e 100%); padding: 12px; border-radius: 8px; box-shadow: 0 4px 12px rgba(157, 78, 221, 0.3); border: 1px solid rgba(157, 78, 221, 0.3);';

const MUTED = 'color: #a099b8; font-size: 12px;';

export function nodeTooltip(node: Pick<GraphNode, 'model'>, nameByKey: ReadonlyMap<string, string> = new Map()): string {
  const { model } = node;
  const color = getEntityVisual(model.ref.entityType).outerColor;
  const lines: string[] = [];
  if (model.subtitle) lines.push(escapeHtml(model.subtitle));
  if (model.ref.entityType === 'organization') {
    lines.push(`${model.visibleMemberCount} of ${model.memberCount} members visible${model.collapsed ? ' (collapsed)' : ''}`);
  }
  if (model.memberships.length > 0) {
    const rows = model.memberships.map(m => {
      const name = nameByKey.get(`${m.organization.entityType}:${m.organization.id}`) ?? 'Organization';
      return `${escapeHtml(name)} (${m.source})`;
    });
    lines.push(`Memberships: ${rows.join(', ')}`);
  }
  const body = lines.map(line => `<br/><span style="${MUTED}">${line}</span>`).join('');
  return `<div style="${CARD_STYLE}"><strong style="color: ${color}; font-size: 14px;">${escapeHtml(model.name)}</strong>${body}</div>`;
}

export function linkTooltip(link: Pick<GraphLink, 'edge'>, nameByKey: ReadonlyMap<string, string>): string {
  const from = escapeHtml(nameByKey.get(link.edge.source) ?? link.edge.source);
  const to = escapeHtml(nameByKey.get(link.edge.target) ?? link.edge.target);
  const rows = describeEdge(link.edge).map(row => `<li>${escapeHtml(row)}</li>`).join('');
  const note = link.edge.summarized ? '<em style="color:#a099b8;">Summarizes connections of collapsed members</em>' : '';
  return `<div style="${CARD_STYLE} color: #e0aaff; font-size: 12px;"><strong>${from} &harr; ${to}</strong><ul style="margin: 4px 0 0 14px; padding: 0;">${rows}</ul>${note}</div>`;
}
