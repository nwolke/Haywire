import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d';
import { Building2, Crosshair, Maximize2, RotateCcw, Target, X } from 'lucide-react';
import type { EntityItem } from '@/types/entity';
import type { EntityKey, EntityRef, GraphModel, ZoomTier } from '@/types/visualization';
import {
  getTierRenderRules,
  getZoomTier,
  isEdgeVisible,
  selectNeighborhoodKeys,
  selectTierVisibleKeys,
  ZOOM_TIER_LABELS,
} from '@/domain/zoomTiers';
import { Button } from '@/app/components/ui/button';
import { createGraphAdapter, type GraphLink, type GraphNode } from './graph/graphAdapter';
import { drawClusters, drawEdge, drawNode } from './graph/graphRenderers';
import { linkTooltip, nodeTooltip } from './graph/graphTooltips';

interface EntityGraphProps {
  model: GraphModel;
  knownEntityKeys?: readonly EntityKey[];
  selectedKey?: EntityKey | null;
  onNodeClick?: (entity: EntityItem) => void;
  onToggleOrganization?: (organization: EntityRef) => void;
  onCollapseAll?: () => void;
  onExpandAll?: () => void;
  zoomTier?: ZoomTier;
  onZoomTierChange?: (tier: ZoomTier) => void;
  width?: number;
  height?: number;
}

const GRAPH_CHARGE_STRENGTH = -600;
const GRAPH_LINK_DISTANCE = 200;
const GRAPH_LINK_STRENGTH = 0.2;

/**
 * Graph shell (Story 3.1): receives a prepared `GraphModel` and delegates
 * drawing to `graph/graphRenderers`, data shaping to `graph/graphAdapter`
 * and tooltips to `graph/graphTooltips`.
 */
export function EntityGraph({
  model,
  knownEntityKeys,
  selectedKey = null,
  onNodeClick,
  onToggleOrganization,
  onCollapseAll,
  onExpandAll,
  zoomTier = 'detail',
  onZoomTierChange,
  width = 800,
  height = 600,
}: EntityGraphProps) {
  const graphRef = useRef<ForceGraphMethods<GraphNode, GraphLink>>();
  const adapter = useMemo(() => createGraphAdapter(), []);
  const graphData = useMemo(() => adapter.toGraphData(model, knownEntityKeys), [adapter, model, knownEntityKeys]);
  const [focusKey, setFocusKey] = useState<EntityKey | null>(null);
  const tierRef = useRef(zoomTier);
  tierRef.current = zoomTier;

  const nameByKey = useMemo(() => new Map(model.nodes.map(n => [n.key as string, n.name])), [model.nodes]);
  const nodesByKey = useMemo(() => new Map(graphData.nodes.map(n => [n.id, n])), [graphData]);

  const activeFocus = focusKey && model.nodes.some(n => n.key === focusKey) ? focusKey : null;
  const visibleKeys = useMemo(() => {
    const pinned = new Set<EntityKey>(selectedKey ? [selectedKey] : []);
    const tierKeys = selectTierVisibleKeys(model, zoomTier, pinned);
    if (!activeFocus) return tierKeys;
    const neighborhood = selectNeighborhoodKeys(model, activeFocus);
    const focusedKeys = new Set([...tierKeys].filter(key => neighborhood.has(key)));
    if (selectedKey && model.nodes.some(node => node.key === selectedKey)) focusedKeys.add(selectedKey);
    return focusedKeys;
  }, [model, zoomTier, selectedKey, activeFocus]);

  const rules = getTierRenderRules(zoomTier);
  const selectedNode = selectedKey ? model.nodes.find(n => n.key === selectedKey) : undefined;

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.d3Force('charge')?.strength?.(GRAPH_CHARGE_STRENGTH);
    const linkForce = graph.d3Force('link');
    if (linkForce) {
      linkForce.distance?.(GRAPH_LINK_DISTANCE).strength?.(GRAPH_LINK_STRENGTH);
    }
  }, [graphData]);

  const handleZoom = useCallback(({ k }: { k: number }) => {
    const next = getZoomTier(k);
    if (next !== tierRef.current) {
      tierRef.current = next;
      onZoomTierChange?.(next);
    }
  }, [onZoomTierChange]);

  const centerOn = (key: EntityKey) => {
    const node = nodesByKey.get(key);
    if (node?.x === undefined || node.y === undefined) return;
    graphRef.current?.centerAt(node.x, node.y, 400);
    graphRef.current?.zoom(2, 400);
  };

  if (model.nodes.length === 0) return null;

  const btn = 'h-7 px-2 text-xs border-primary/30 bg-card/80 hover:bg-primary/10';

  return (
    <div
      role="group"
      aria-label={`Relationship graph: ${model.nodes.length} entities, ${model.edges.length} connections`}
      className="relative border border-primary/30 rounded-2xl overflow-hidden shadow-2xl shadow-primary/10 bg-gradient-to-br from-card to-secondary/20 h-full"
    >
      <ForceGraph2D<GraphNode, GraphLink>
        ref={graphRef}
        graphData={graphData}
        nodeId="id"
        cooldownTime={6000}
        nodeLabel={(node: GraphNode) => nodeTooltip(node, nameByKey)}
        nodeVisibility={(node: GraphNode) => visibleKeys.has(node.id as EntityKey)}
        linkVisibility={(link: GraphLink) => isEdgeVisible(link.edge, visibleKeys)}
        linkLabel={(link: GraphLink) => linkTooltip(link, nameByKey)}
        onRenderFramePre={(ctx: CanvasRenderingContext2D, scale: number) => {
          drawClusters(ctx, scale, model.clusters, nodesByKey, key => visibleKeys.has(key as EntityKey), rules.showClusterHeaders);
        }}
        nodeCanvasObjectMode={() => 'replace'}
        nodeCanvasObject={(node: GraphNode, ctx: CanvasRenderingContext2D, scale: number) => {
          try {
            drawNode(node, ctx, scale, node.id === selectedKey, rules);
          } catch { /* skip frame if canvas values are invalid */ }
        }}
        linkCanvasObjectMode={() => 'replace'}
        linkCanvasObject={(link: GraphLink, ctx: CanvasRenderingContext2D, scale: number) => {
          try {
            drawEdge(link, ctx, scale, rules.showEdgeDetail);
          } catch { /* skip frame if canvas values are invalid */ }
        }}
        onNodeClick={(node: GraphNode) => onNodeClick?.(node.model.entity)}
        onNodeRightClick={(node: GraphNode, event: MouseEvent) => {
          event.preventDefault();
          if (node.model.ref.entityType === 'organization') onToggleOrganization?.(node.model.ref);
        }}
        onZoom={handleZoom}
        width={width}
        height={height}
        backgroundColor="#0f0a1e"
      />

      <div className="absolute top-2 left-2 flex flex-col gap-1.5 items-start">
        <span
          className="rounded-md bg-card/80 border border-primary/30 px-2 py-0.5 text-xs text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          Zoom: {ZOOM_TIER_LABELS[zoomTier]}
        </span>
        {activeFocus && (
          <Button size="sm" className="h-7 text-xs" onClick={() => setFocusKey(null)} aria-label="Exit neighborhood focus">
            <X className="size-3 mr-1" />
            Exit focus: {nameByKey.get(activeFocus)}
          </Button>
        )}
      </div>

      <div className="absolute top-2 right-2 flex flex-wrap gap-1.5 justify-end max-w-[70%]" role="toolbar" aria-label="Graph navigation">
        <Button variant="outline" className={btn} onClick={() => graphRef.current?.zoomToFit(400, 40)} aria-label="Fit to view">
          <Maximize2 className="size-3 mr-1" />Fit
        </Button>
        <Button variant="outline" className={btn} onClick={() => graphRef.current?.zoom(1, 400)} aria-label="Reset zoom">
          <RotateCcw className="size-3 mr-1" />Reset
        </Button>
        <Button variant="outline" className={btn} disabled={!selectedKey} onClick={() => selectedKey && centerOn(selectedKey)} aria-label="Focus selected">
          <Crosshair className="size-3 mr-1" />Center
        </Button>
        <Button
          variant="outline"
          className={btn}
          disabled={!selectedKey}
          aria-pressed={activeFocus !== null}
          onClick={() => setFocusKey(activeFocus ? null : selectedKey)}
          aria-label="Isolate neighborhood of selected entity"
        >
          <Target className="size-3 mr-1" />Neighborhood
        </Button>
        {selectedNode?.ref.entityType === 'organization' && onToggleOrganization && (
          <Button variant="outline" className={btn} onClick={() => onToggleOrganization(selectedNode.ref)} aria-label={selectedNode.collapsed ? 'Expand organization' : 'Collapse organization'}>
            <Building2 className="size-3 mr-1" />{selectedNode.collapsed ? 'Expand' : 'Collapse'}
          </Button>
        )}
        {onCollapseAll && (
          <Button variant="outline" className={btn} onClick={onCollapseAll} aria-label="Collapse all organizations">Collapse all</Button>
        )}
        {onExpandAll && (
          <Button variant="outline" className={btn} onClick={onExpandAll} aria-label="Expand all organizations">Expand all</Button>
        )}
      </div>
    </div>
  );
}
