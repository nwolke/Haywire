import type { GraphEdgeModel, GraphModel, GraphNodeModel } from '@/types/visualization';
import { getEdgeStyle, type EdgeStyle } from '@/domain/edgeStyles';

export interface GraphNode {
  id: string;
  model: GraphNodeModel;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number;
  fy?: number;
}

export interface GraphLink {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  edge: GraphEdgeModel;
  style: EdgeStyle;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

const structureSignature = (model: GraphModel) => [
  model.nodes.map(n => `${n.key}|${n.collapsed ? 1 : 0}|${n.visibleMemberCount}|${n.memberships.length}`).join(','),
  model.edges.map(e => `${e.key}|${e.attitudeScore}|${e.relationships.map(r => r.relationshipId).join('.')}`).join(','),
].join('#');

/**
 * Converts the prepared graph model into force-graph data (Story 3.1).
 * Node objects are reused by key so existing layout positions survive filter
 * changes, and an unchanged structure returns the identical data object so
 * the force simulation is not restarted by unrelated re-renders (Story 6.2).
 */
export function createGraphAdapter() {
  const nodeCache = new Map<string, GraphNode>();
  let lastSignature = '';
  let lastData: GraphData = { nodes: [], links: [] };

  return {
    toGraphData(model: GraphModel, retainedKeys: readonly string[] = model.nodes.map(node => node.key)): GraphData {
      const nodes = model.nodes.map(nodeModel => {
        const cached = nodeCache.get(nodeModel.key);
        if (cached) {
          cached.model = nodeModel;
          return cached;
        }
        const created: GraphNode = { id: nodeModel.key, model: nodeModel };
        nodeCache.set(nodeModel.key, created);
        return created;
      });

      const retained = new Set([...retainedKeys, ...nodes.map(node => node.id)]);
      for (const key of nodeCache.keys()) {
        if (!retained.has(key)) nodeCache.delete(key);
      }

      const signature = structureSignature(model);
      if (signature === lastSignature) {
        const edgesByKey = new Map(model.edges.map(edge => [edge.key, edge]));
        lastData.links.forEach(link => {
          const edge = edgesByKey.get(link.id);
          if (edge) {
            link.edge = edge;
            link.style = getEdgeStyle(edge);
          }
        });
        return lastData;
      }

      lastSignature = signature;
      lastData = {
        nodes,
        links: model.edges.map(edge => ({
          id: edge.key,
          source: edge.source,
          target: edge.target,
          edge,
          style: getEdgeStyle(edge),
        })),
      };
      return lastData;
    },
  };
}
