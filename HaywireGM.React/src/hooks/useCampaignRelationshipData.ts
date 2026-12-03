import { useCallback, useMemo, useRef } from 'react';
import { useNPCData } from '@/hooks/useNPCData';
import { usePCData } from '@/hooks/usePCData';
import { useOrganizationData } from '@/hooks/useOrganizationData';
import { buildCampaignDataset } from '@/domain/campaignDataset';

/**
 * Single campaign data boundary (Story 6.1): wraps the NPC/PC/organization
 * hooks, exposes one normalized dataset, one loading/error state, and a
 * refresh that collapses concurrent calls into a single in-flight request.
 */
export function useCampaignRelationshipData(campaignId: number | undefined) {
  const npcData = useNPCData(campaignId);
  const pcData = usePCData(campaignId);
  const orgData = useOrganizationData();

  const { npcs, relationships } = npcData;
  const { pcs } = pcData;
  const { organizations } = orgData;
  const dataset = useMemo(
    () => buildCampaignDataset(npcs, pcs, organizations, relationships),
    [npcs, pcs, organizations, relationships],
  );

  const loading = npcData.loading || pcData.loading || orgData.loading;
  const error = [npcData.error, pcData.error, orgData.error].filter(Boolean).join('; ') || null;

  const inFlight = useRef<Promise<void> | null>(null);
  const { refreshNpcs } = npcData;
  const { refreshPcs } = pcData;
  const { refreshOrganizations } = orgData;
  const refresh = useCallback(() => {
    if (!inFlight.current) {
      inFlight.current = Promise.all([refreshNpcs(), refreshPcs(), refreshOrganizations()])
        .then(() => undefined)
        .finally(() => { inFlight.current = null; });
    }
    return inFlight.current;
  }, [refreshNpcs, refreshPcs, refreshOrganizations]);

  return { npcData, pcData, orgData, dataset, loading, error, refresh };
}
