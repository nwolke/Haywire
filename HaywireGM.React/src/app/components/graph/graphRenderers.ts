import type { NodeShape } from '@/domain/entityVisuals';
import { getEntityVisual } from '@/domain/entityVisuals';
import type { TierRenderRules } from '@/domain/zoomTiers';
import type { GraphLink, GraphNode } from './graphAdapter';
import { computeClusterBounds } from '@/domain/graphGeometry';
import type { GraphClusterModel } from '@/types/visualization';

const BADGE_COLOR = '#0ea5e9';

export function traceShape(ctx: CanvasRenderingContext2D, shape: NodeShape, x: number, y: number, r: number) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, r, 0, 2 * Math.PI, false);
    return;
  }
  const sides = shape === 'diamond' ? 4 : 6;
  const offset = shape === 'diamond' ? -Math.PI / 2 : 0;
  const radius = shape === 'diamond' ? r * 1.25 : r;
  for (let i = 0; i < sides; i += 1) {
    const angle = offset + (i * 2 * Math.PI) / sides;
    const px = x + radius * Math.cos(angle);
    const py = y + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawNode(
  node: GraphNode,
  ctx: CanvasRenderingContext2D,
  globalScale: number,
  selected: boolean,
  rules: TierRenderRules,
) {
  const { x, y } = node;
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return;
  if (!Number.isFinite(globalScale) || globalScale === 0) return;

  const { model } = node;
  const visual = getEntityVisual(model.ref.entityType);
  const baseRadius = model.collapsed ? 9 : 6;
  const radius = selected ? baseRadius + 3 : baseRadius;
  const glowRadius = radius + 5;

  const glow = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
  glow.addColorStop(0, visual.glowColor);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, glowRadius, 0, 2 * Math.PI, false);
  ctx.fill();

  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, visual.innerColor);
  fill.addColorStop(1, visual.outerColor);
  ctx.fillStyle = fill;
  traceShape(ctx, visual.shape, x, y, radius);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffffff' : visual.borderColor;
  ctx.lineWidth = (selected ? 3 : 2) / globalScale;
  if (model.collapsed) ctx.setLineDash([3 / globalScale, 2 / globalScale]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (rules.showBadges && model.memberships.length > 0) {
    const badgeRadius = 4 / globalScale * 1.2;
    const bx = x + radius;
    const by = y - radius;
    ctx.fillStyle = BADGE_COLOR;
    ctx.beginPath();
    ctx.arc(bx, by, badgeRadius, 0, 2 * Math.PI, false);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${badgeRadius * 1.3}px Sans-Serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(model.memberships.length), bx, by);
  }

  const label = model.collapsed ? `${model.name} (${model.memberCount})` : model.name;
  const fontSize = 14 / globalScale;
  ctx.font = `bold ${fontSize}px Sans-Serif`;
  const textWidth = ctx.measureText(label).width;
  const boxW = textWidth + fontSize * 0.6;
  const boxH = fontSize * 1.6;
  const labelY = y + radius + 6;

  ctx.fillStyle = 'rgba(26, 19, 51, 0.95)';
  ctx.fillRect(x - boxW / 2, labelY, boxW, boxH);
  ctx.strokeStyle = selected ? visual.outerColor : visual.borderColor;
  ctx.lineWidth = (selected ? 1.5 : 1) / globalScale;
  ctx.strokeRect(x - boxW / 2, labelY, boxW, boxH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = visual.labelColor;
  ctx.fillText(label, x, labelY + boxH / 2);
}

export function drawEdge(link: GraphLink, ctx: CanvasRenderingContext2D, globalScale: number, detailed: boolean) {
  const { source, target } = link;
  if (typeof source === 'string' || typeof target === 'string') return;
  if (source.x === undefined || source.y === undefined || target.x === undefined || target.y === undefined) return;
  if (![source.x, source.y, target.x, target.y].every(Number.isFinite)) return;

  const lines = detailed ? link.style.lines : link.style.lines.slice(0, 1);
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const gap = (link.style.width + 1.5) / Math.max(globalScale, 0.1) * 0.6;

  lines.forEach((line, index) => {
    const offset = (index - (lines.length - 1) / 2) * gap;
    ctx.beginPath();
    ctx.setLineDash(detailed ? line.dash.map(d => d / globalScale * 1.5) : []);
    ctx.strokeStyle = line.color;
    ctx.lineWidth = link.style.width / (lines.length > 1 ? 1.6 : 1);
    ctx.moveTo(source.x! + nx * offset, source.y! + ny * offset);
    ctx.lineTo(target.x! + nx * offset, target.y! + ny * offset);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  if (detailed && link.edge.relationships.length > 1) {
    const mx = (source.x + target.x) / 2;
    const my = (source.y + target.y) / 2;
    const fontSize = 10 / globalScale;
    ctx.font = `bold ${fontSize}px Sans-Serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(26, 19, 51, 0.95)';
    ctx.fillRect(mx - fontSize, my - fontSize * 0.7, fontSize * 2, fontSize * 1.4);
    ctx.fillStyle = '#e0aaff';
    ctx.fillText(`×${link.edge.relationships.length}`, mx, my);
  }
}

export function drawClusters(
  ctx: CanvasRenderingContext2D,
  globalScale: number,
  clusters: GraphClusterModel[],
  nodesByKey: ReadonlyMap<string, GraphNode>,
  isVisible: (key: string) => boolean,
  showHeaders: boolean,
) {
  const visual = getEntityVisual('organization');
  for (const cluster of clusters) {
    if (!isVisible(cluster.key)) continue;
    const clusterKeys = new Set<string>([cluster.key, ...cluster.memberKeys]);
    const clusterNodes = [...clusterKeys]
      .filter(isVisible)
      .map(key => nodesByKey.get(key))
      .filter((n): n is GraphNode => n !== undefined && n.x !== undefined && n.y !== undefined)
      .filter(n => Number.isFinite(n.x) && Number.isFinite(n.y));
    const members = clusterNodes.map(n => ({ x: n.x as number, y: n.y as number }));
    if (members.length < 2) continue;
    const outsiders = [...nodesByKey.values()]
      .filter(node => isVisible(node.id) && !clusterKeys.has(node.id))
      .filter(node => node.x !== undefined && node.y !== undefined && Number.isFinite(node.x) && Number.isFinite(node.y))
      .map(node => ({ x: node.x as number, y: node.y as number }));
    const bounds = computeClusterBounds(members, 34, outsiders);
    if (!bounds) continue;

    ctx.save();
    ctx.fillStyle = 'rgba(59, 130, 246, 0.06)';
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
    ctx.lineWidth = 1.5 / globalScale;
    ctx.setLineDash([6 / globalScale, 4 / globalScale]);
    ctx.beginPath();
    ctx.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 18);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    if (showHeaders) {
      ctx.font = `600 ${12 / globalScale}px Sans-Serif`;
      ctx.fillStyle = visual.labelColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${cluster.name} · ${cluster.memberKeys.length}${cluster.memberKeys.length < cluster.memberCount ? ` of ${cluster.memberCount}` : ''} members`, bounds.x + 8 / globalScale, bounds.y - 3 / globalScale);
    }
    ctx.restore();
  }
}
