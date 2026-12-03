import { describe, expect, it } from 'vitest';
import type { NPC } from '@/types/npc';
import { buildCampaignDataset } from '@/domain/campaignDataset';

const npc = (id: number, faction?: string) => ({ id, name: `N${id}`, faction, campaignId: 1 }) as NPC;

describe('buildCampaignDataset', () => {
  it('infers membership from faction text as derived read-only relationships', () => {
    const data = buildCampaignDataset([npc(1, 'Thieves')], [], [], []);
    expect(data.organizationEntities[0]).toMatchObject({ name: 'Thieves', isSynthetic: true });
    expect(data.relationships.filter(r => r.isDerived)).toHaveLength(1);
  });

  it('does not duplicate when an explicit membership already exists', () => {
    const orgs = [{ id: 5, name: 'Thieves' }] as never[];
    const explicit = [{ id: 9, entityType1: 'npc', npcId1: 1, entityType2: 'organization', npcId2: 5, type: 'member', attitudeScore: 0 }] as never[];
    const data = buildCampaignDataset([npc(1, 'Thieves')], [], orgs, explicit);
    expect(data.relationships.filter(r => r.isDerived)).toHaveLength(0);
  });

  it('reports dangling relationships as warnings instead of throwing', () => {
    const rels = [{ id: 3, entityType1: 'npc', npcId1: 1, entityType2: 'npc', npcId2: 404, type: 'ally', attitudeScore: 0 }] as never[];
    expect(buildCampaignDataset([npc(1)], [], [], rels).warnings).toHaveLength(1);
  });
});
