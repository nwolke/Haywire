import type { NPC, Relationship } from '@/types/npc';
import type { PC } from '@/types/pc';
import type { Organization } from '@/types/organization';
import type { EntityItem } from '@/types/entity';
import { deriveExplicitMemberships } from '@/domain/visualizationSelectors';
import { resolveMemberships } from '@/domain/membershipPrecedence';

// Client-only ID bands for derived data, far from backend-generated positive IDs and from each other.
export const SYNTHETIC_ORGANIZATION_ID_BASE = -1_000_000;
export const SYNTHETIC_MEMBERSHIP_RELATIONSHIP_ID_BASE = -2_000_000;

function getSyntheticOrganizationId(memberNpcId: number): number {
  return SYNTHETIC_ORGANIZATION_ID_BASE - memberNpcId;
}

export interface CampaignDatasetWarning {
  relationshipId: number;
  message: string;
}

/** Single normalized dataset consumed by every visualization selector (Story 6.1). */
export interface CampaignDataset {
  entities: EntityItem[];
  organizationEntities: EntityItem[];
  /** Real relationships plus synthetic memberships inferred from legacy NPC faction text. */
  relationships: Relationship[];
  /** Recoverable problems, e.g. relationships pointing at entities that no longer exist. */
  warnings: CampaignDatasetWarning[];
}

export function buildCampaignDataset(
  npcs: NPC[],
  pcs: PC[],
  organizations: Organization[],
  relationships: Relationship[],
): CampaignDataset {
  const factionNamesByKey = new Map<string, string>();
  const factionMemberIdsByKey = new Map<string, number>();
  npcs.forEach(npc => {
    const factionName = npc.faction?.trim();
    if (factionName) {
      const factionKey = factionName.toLowerCase();
      if (!factionNamesByKey.has(factionKey)) factionNamesByKey.set(factionKey, factionName);
      const currentMemberId = factionMemberIdsByKey.get(factionKey);
      if (currentMemberId === undefined || npc.id < currentMemberId) {
        factionMemberIdsByKey.set(factionKey, npc.id);
      }
    }
  });

  const relationshipOrganizationIds = new Set<number>();
  relationships.forEach(rel => {
    if (rel.entityType1 === 'organization') relationshipOrganizationIds.add(rel.npcId1);
    if (rel.entityType2 === 'organization') relationshipOrganizationIds.add(rel.npcId2);
  });

  const matchedFactionKeys = new Set<string>();
  const realOrganizations = organizations
    .filter(org => {
      const key = org.name.trim().toLowerCase();
      const matchesFaction = factionNamesByKey.has(key);
      if (matchesFaction) matchedFactionKeys.add(key);
      return matchesFaction || relationshipOrganizationIds.has(org.id);
    })
    .map((organization): EntityItem => ({
      id: organization.id,
      name: organization.name,
      entityType: 'organization',
      description: organization.description,
    }));

  const fallbackOrganizations = Array.from(factionNamesByKey.values())
    .filter(name => !matchedFactionKeys.has(name.toLowerCase()))
    .map((name): EntityItem => ({
      id: getSyntheticOrganizationId(factionMemberIdsByKey.get(name.toLowerCase())!),
      name,
      entityType: 'organization',
      isSynthetic: true,
    }));

  const organizationEntities = [...realOrganizations, ...fallbackOrganizations];
  const organizationByName = new Map(organizationEntities.map(o => [o.name.trim().toLowerCase(), o]));

  // Explicit membership wins over legacy faction text (see membershipPrecedence.ts).
  const memberships = resolveMemberships(deriveExplicitMemberships(relationships), npcs, organizationByName);
  const npcById = new Map(npcs.map(npc => [npc.id, npc]));
  const inferred = memberships
    .filter(membership => membership.source === 'inferred')
    .map((membership, index): Relationship => ({
      id: SYNTHETIC_MEMBERSHIP_RELATIONSHIP_ID_BASE - index,
      npcId1: membership.member.id,
      npcId2: membership.organization.id,
      entityType1: membership.member.entityType,
      entityType2: membership.organization.entityType,
      type: 'member',
      description: membership.description,
      attitudeScore: 0,
      campaignId: npcById.get(membership.member.id)?.campaignId,
      isDerived: true,
    }));

  const entities: EntityItem[] = [
    ...npcs.map((npc): EntityItem => ({
      id: npc.id,
      name: npc.name,
      entityType: 'npc',
      lineage: npc.lineage,
      class: npc.class,
      description: npc.description,
      faction: npc.faction,
      notes: npc.notes,
      campaignId: npc.campaignId,
    })),
    ...pcs.map((pc): EntityItem => ({
      id: pc.id,
      name: pc.name,
      entityType: 'pc',
      description: pc.description,
      campaignId: pc.campaignId,
    })),
    ...organizationEntities,
  ];

  const allRelationships = [...relationships, ...inferred];
  const known = new Set(entities.map(e => `${e.entityType}:${e.id}`));
  const warnings: CampaignDatasetWarning[] = relationships
    .filter(rel => !known.has(`${rel.entityType1}:${rel.npcId1}`) || !known.has(`${rel.entityType2}:${rel.npcId2}`))
    .map(rel => ({
      relationshipId: rel.id,
      message: `Relationship ${rel.id} references an entity that is missing from this campaign and was skipped.`,
    }));

  return { entities, organizationEntities, relationships: allRelationships, warnings };
}
