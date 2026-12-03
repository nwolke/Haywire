import type { EntityItem } from '@/types/entity';
import type { Relationship } from '@/types/npc';
import type {
  EntityKey,
  EntityRef,
  GraphClusterModel,
  GraphEdgeModel,
  GraphModel,
  GraphNodeModel,
  MembershipRecord,
  RelationshipFilterCriteria,
  VisualizationRelationship,
} from '@/types/visualization';
import { toEntityKey } from '@/types/visualization';
import { filterCampaignData } from '@/domain/visualizationFilters';
import { aggregateEdges, normalizeRelationships } from '@/domain/visualizationSelectors';

/**
 * Builds the prepared graph model consumed by the graph shell, matrix,
 * hierarchy and text summary (Stories 3.1-3.5, 5.x). Pure and
 * framework-free so every rule below is unit tested.
 *
 * Rules:
 * - Relationships touching an organization (other than org-to-org) are
 *   memberships. They become badges/clusters, never graph edges.
 * - One edge per unordered entity pair; parallel relationships are stacked.
 * - A collapsed organization hides a member only when ALL of that member's
 *   organizations are collapsed. Edges of hidden members are re-routed to
 *   the first collapsed organization and summarized; edges that would
 *   become internal to a collapsed organization are dropped.
 */
export interface GraphModelInput {
  entities: EntityItem[];
  relationships: Relationship[];
  filters: RelationshipFilterCriteria;
  search?: string;
  collapsedOrganizations?: readonly string[];
  /** Keys that must never be hidden by collapse (e.g. the current selection). */
  pinned?: readonly EntityKey[];
}

const keyOf = (type: EntityItem['entityType'], id: number): EntityKey => toEntityKey({ entityType: type, id });

function splitRelationship(rel: Relationship): { membership?: { member: EntityRef; organization: EntityRef } } {
  const a: EntityRef = { entityType: rel.entityType1, id: rel.npcId1 };
  const b: EntityRef = { entityType: rel.entityType2, id: rel.npcId2 };
  if (a.entityType === 'organization' && b.entityType !== 'organization') return { membership: { member: b, organization: a } };
  if (b.entityType === 'organization' && a.entityType !== 'organization') return { membership: { member: a, organization: b } };
  return {};
}

export function buildGraphViewModel(input: GraphModelInput): GraphModel {
  const { entities, relationships, filters, search = '', collapsedOrganizations = [], pinned = [] } = input;
  const filtered = filterCampaignData(entities, relationships, filters, search);

  const entityByKey = new Map<EntityKey, EntityItem>();
  filtered.entities.forEach(entity => entityByKey.set(keyOf(entity.entityType, entity.id), entity));

  const membershipByPair = new Map<string, MembershipRecord>();
  const social: Relationship[] = [];
  for (const rel of filtered.relationships) {
    const { membership } = splitRelationship(rel);
    if (!membership) {
      social.push(rel);
      continue;
    }
    const pair = `${toEntityKey(membership.member)}|${toEntityKey(membership.organization)}`;
    const record: MembershipRecord = {
      member: membership.member,
      organization: membership.organization,
      source: rel.isDerived ? 'inferred' : 'explicit',
      relationshipId: rel.isDerived ? undefined : rel.id,
      description: rel.description,
    };
    const existing = membershipByPair.get(pair);
    // Explicit memberships always win over inferred ones for the same pair.
    if (!existing || (existing.source === 'inferred' && record.source === 'explicit')) {
      membershipByPair.set(pair, record);
    }
  }
  const memberships = Array.from(membershipByPair.values());

  const orgsOfMember = new Map<EntityKey, EntityKey[]>();
  const membersOfOrg = new Map<EntityKey, EntityKey[]>();
  for (const m of memberships) {
    const memberKey = toEntityKey(m.member);
    const orgKey = toEntityKey(m.organization);
    orgsOfMember.set(memberKey, [...(orgsOfMember.get(memberKey) ?? []), orgKey]);
    membersOfOrg.set(orgKey, [...(membersOfOrg.get(orgKey) ?? []), memberKey]);
  }

  const collapsed = new Set<EntityKey>(
    collapsedOrganizations.filter((key): key is EntityKey => entityByKey.get(key as EntityKey)?.entityType === 'organization'),
  );
  const pinnedSet = new Set(pinned);

  // member key -> collapsed organization that stands in for it
  const aliasOf = new Map<EntityKey, EntityKey>();
  for (const [memberKey, orgKeys] of orgsOfMember) {
    if (pinnedSet.has(memberKey) || orgKeys.length === 0) continue;
    if (orgKeys.every(orgKey => collapsed.has(orgKey))) {
      aliasOf.set(memberKey, [...orgKeys].sort()[0]);
    }
  }
  const resolve = (key: EntityKey) => aliasOf.get(key) ?? key;

  const nodes: GraphNodeModel[] = [];
  for (const entity of filtered.entities) {
    const key = keyOf(entity.entityType, entity.id);
    if (aliasOf.has(key)) continue;
    const members = membersOfOrg.get(key) ?? [];
    nodes.push({
      key,
      ref: { entityType: entity.entityType, id: entity.id },
      entity,
      name: entity.name,
      subtitle: entity.entityType === 'npc'
        ? [entity.lineage, entity.class].filter(Boolean).join(' • ') || undefined
        : entity.entityType === 'pc' ? 'Player Character' : 'Organization',
      memberships: memberships.filter(m => toEntityKey(m.member) === key),
      memberCount: members.length,
      visibleMemberCount: members.filter(memberKey => !aliasOf.has(memberKey)).length,
      collapsed: collapsed.has(key),
    });
  }

  const summarizedPairs = new Set<string>();
  const pairKey = (a: EntityKey, b: EntityKey) => (a <= b ? `${a}|${b}` : `${b}|${a}`);
  const routed: VisualizationRelationship[] = [];
  for (const rel of normalizeRelationships(social)) {
    const sourceKey = toEntityKey(rel.source);
    const targetKey = toEntityKey(rel.target);
    const from = resolve(sourceKey);
    const to = resolve(targetKey);
    if (from === to) continue;
    const rerouted = from !== sourceKey || to !== targetKey;
    const [fromType, fromId] = from.split(':');
    const [toType, toId] = to.split(':');
    if (rerouted) summarizedPairs.add(pairKey(from, to));
    routed.push({
      ...rel,
      source: rerouted ? { entityType: fromType as EntityRef['entityType'], id: Number(fromId) } : rel.source,
      target: rerouted ? { entityType: toType as EntityRef['entityType'], id: Number(toId) } : rel.target,
    });
  }

  const edges: GraphEdgeModel[] = aggregateEdges(routed).map(edge => {
    const source = toEntityKey(edge.source);
    const target = toEntityKey(edge.target);
    const key = pairKey(source, target);
    return {
      key,
      source,
      target,
      relationships: edge.relationships,
      attitudeScore: edge.attitudeScore,
      categories: edge.categories,
      summarized: summarizedPairs.has(key),
    };
  });

  const nodeKeys = new Set(nodes.map(node => node.key));
  const clusters: GraphClusterModel[] = [];
  for (const node of nodes) {
    if (node.ref.entityType !== 'organization' || node.collapsed) continue;
    const memberKeys = (membersOfOrg.get(node.key) ?? []).filter(key => nodeKeys.has(key));
    if (memberKeys.length === 0) continue;
    clusters.push({ key: node.key, organization: node.ref, name: node.name, memberKeys, memberCount: node.memberCount });
  }

  return { nodes, edges, clusters, memberships, emptyReason: filtered.emptyReason };
}

/** Plain-language summary of an edge's underlying relationships, e.g. for tooltips and text views. */
export function describeEdge(edge: GraphEdgeModel): string[] {
  return edge.relationships.map(detail => {
    const description = detail.description ? ` - ${detail.description}` : '';
    return `${detail.type} (attitude ${detail.attitudeScore})${description}`;
  });
}
