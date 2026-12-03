import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useParams, Navigate } from "react-router-dom";
import { NPC } from "@/types/npc";
import { PC } from "@/types/pc";
import { Organization } from "@/types/organization";
import { useCampaignRelationshipData } from "@/hooks/useCampaignRelationshipData";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { RelationshipMatrix } from "@/app/components/RelationshipMatrix";
import { OrganizationHierarchy } from "@/app/components/OrganizationHierarchy";
import { GraphTextSummary } from "@/app/components/GraphTextSummary";
import { buildGraphViewModel } from "@/domain/graphViewModel";
import type { EntityRef, ViewMode } from "@/types/visualization";
import { toEntityKey } from "@/types/visualization";
import { useCampaignData } from "@/hooks/useCampaignData";
import { EntityGraph } from "@/app/components/EntityGraph";
import { GraphLegend } from "@/app/components/GraphLegend";
import { RelationshipFilterPanel } from "@/app/components/RelationshipFilterPanel";
import { ViewState } from "@/app/components/ViewState";
import { EntityDetailPanel } from "@/app/components/EntityDetailPanel";
import { NPCForm } from "@/app/components/NPCForm";
import { PCForm } from "@/app/components/PCForm";
import { OrganizationForm } from "@/app/components/OrganizationForm";
import { Header } from "@/app/components/Header";
import { CampaignAnalyticsPanel } from "@/app/components/CampaignAnalyticsPanel";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { ScrollArea } from "@/app/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import {
  RefreshCw,
  LogIn,
  Search,
  Shield,
  User,
  Building2,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { FALLBACK_RELATIONSHIP_METADATA, listKnownRelationshipTypes, MEMBERSHIP_METADATA } from "@/domain/relationshipMetadata";
import { describeActiveFilters, filterCampaignData } from "@/domain/visualizationFilters";
import { useVisualizationState } from "@/hooks/useVisualizationState";

export function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const campaignId = id ? Number(id) : undefined;
  const { isAuthenticated, loginWithCognito, loading: authLoading } = useAuth();

  // Fetch campaign info for breadcrumb
  const { campaigns } = useCampaignData();
  const campaign = campaigns.find(c => c.id === campaignId);

    // Single data boundary: one normalized dataset, one loading/error state, de-duplicated refresh.
  const { npcData, pcData, orgData, dataset, loading, error, refresh: handleRefresh } = useCampaignRelationshipData(campaignId);
  const { npcs, saveNPC, deleteNPC, addRelationship, deleteRelationship, updateRelationship } = npcData;
  const { pcs, savePc, deletePc } = pcData;
  const { organizations, refreshOrganizations, saveOrganization, deleteOrganization } = orgData;
  const { entities, organizationEntities, relationships: allRelationships, warnings } = dataset;

  const { state: viz, actions: vizActions } = useVisualizationState(campaignId);
  const { search, filters } = viz;
  const activeCenterTab = viz.viewMode;
  const selectedEntityKey = viz.selected;

  const selectedEntity = useMemo(
    () => selectedEntityKey
      ? entities.find(entity => (
        entity.id === selectedEntityKey.id &&
        entity.entityType === selectedEntityKey.entityType
      )) ?? null
      : null,
    [entities, selectedEntityKey],
  );

  // NPC form state
  const [npcFormOpen, setNpcFormOpen] = useState(false);
  const [editingNPC, setEditingNPC] = useState<NPC | null>(null);

  // PC form state
  const [pcFormOpen, setPcFormOpen] = useState(false);
  const [editingPC, setEditingPC] = useState<PC | null>(null);

  // Organization form state
  const [orgFormOpen, setOrgFormOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);

  // Canvas sizing
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const updateCanvasSize = useCallback((width: number, height: number) => {
    if (width <= 0 || height <= 0) return;
    setCanvasSize({ width: Math.floor(width), height: Math.floor(height) });
  }, []);

  useEffect(() => {
    const container = canvasContainerRef.current;
    let observer: ResizeObserver | null = null;

    if (activeCenterTab === "graph" && container) {
      const rect = container.getBoundingClientRect();
      updateCanvasSize(rect.width, rect.height);

      observer = new ResizeObserver(entries => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          updateCanvasSize(width, height);
        }
      });
      observer.observe(container);
    }

    return () => observer?.disconnect();
  }, [activeCenterTab, updateCanvasSize]);

  const debouncedSearch = useDebouncedValue(search, 200);
  const selectedKey = selectedEntity ? toEntityKey({ entityType: selectedEntity.entityType, id: selectedEntity.id }) : null;

  // Full model (nothing collapsed) feeds list/matrix/hierarchy; the graph model applies collapse.
  const fullModel = useMemo(
    () => buildGraphViewModel({ entities, relationships: allRelationships, filters, search: debouncedSearch }),
    [entities, allRelationships, filters, debouncedSearch],
  );
  const knownEntityKeys = useMemo(
    () => entities.map(entity => toEntityKey({ entityType: entity.entityType, id: entity.id })),
    [entities],
  );
  const relationshipLegend = useMemo(() => {
    const rawTypes = Array.from(new Set(allRelationships.map(relationship => relationship.type)));
    const knownEntries = listKnownRelationshipTypes();
    const knownTypes = new Set(knownEntries.map(entry => entry.type));
    const typesFor = (type: string) => rawTypes.filter(rawType => rawType.trim().toLowerCase() === type);
    const membershipTypes = Array.from(new Set(
      allRelationships
        .filter(relationship => (relationship.entityType1 === 'organization') !== (relationship.entityType2 === 'organization'))
        .map(relationship => relationship.type),
    ));
    return [
      ...knownEntries.map(entry => ({
        type: entry.type,
        filterTypes: typesFor(entry.type),
        color: entry.color,
        label: entry.label,
      })),
      {
        type: MEMBERSHIP_METADATA.type,
        filterTypes: membershipTypes,
        color: MEMBERSHIP_METADATA.color,
        label: MEMBERSHIP_METADATA.label,
      },
      {
        type: 'other',
        filterTypes: rawTypes.filter(rawType => !knownTypes.has(rawType.trim().toLowerCase())),
        color: FALLBACK_RELATIONSHIP_METADATA.color,
        label: FALLBACK_RELATIONSHIP_METADATA.label,
      },
    ];
  }, [allRelationships]);
  const graphModel = useMemo(
    () => buildGraphViewModel({
      entities,
      relationships: allRelationships,
      filters,
      search: debouncedSearch,
      collapsedOrganizations: viz.collapsedOrganizations,
      pinned: selectedKey ? [selectedKey] : [],
    }),
    [entities, allRelationships, filters, debouncedSearch, viz.collapsedOrganizations, selectedKey],
  );
  const filteredEntities = useMemo(() => fullModel.nodes.map(n => n.entity), [fullModel]);
  const emptyReason = fullModel.emptyReason;
  const activeFilterDescriptions = describeActiveFilters(filters, debouncedSearch);

  const analyticsData = useMemo(() => {
    const visible = new Set(filteredEntities.map(e => toEntityKey({ entityType: e.entityType, id: e.id })));
    const keep = (type: 'npc' | 'pc', id: number) => visible.has(toEntityKey({ entityType: type, id }));
    const filtered = filterCampaignData(entities, allRelationships, filters, debouncedSearch);
    return {
      npcs: npcs.filter(n => keep('npc', n.id)),
      pcs: pcs.filter(p => keep('pc', p.id)),
      organizations: filteredEntities.filter(e => e.entityType === 'organization'),
      relationships: filtered.relationships,
    };
  }, [filteredEntities, entities, allRelationships, filters, debouncedSearch, npcs, pcs]);

  const organizationKeys = useMemo(
    () => fullModel.nodes.filter(n => n.ref.entityType === 'organization').map(n => n.key as string),
    [fullModel],
  );
  const selectFromView = useCallback(
    (node: { ref: EntityRef }) => vizActions.select(node.ref),
    [vizActions],
  );

  const viewState = loading && entities.length === 0
    ? <ViewState kind="loading" />
    : error && entities.length === 0
      ? <ViewState kind="error" errorMessage={error} onRetry={handleRefresh} onReset={vizActions.resetFilters} />
      : emptyReason
        ? <ViewState kind={emptyReason === 'no-entities' ? 'empty' : 'filtered-empty'} activeFilters={activeFilterDescriptions} onReset={vizActions.resetFilters} />
        : null;

  // NPC CRUD handlers
  const handleAddNPC = () => {
    setEditingNPC(null);
    setNpcFormOpen(true);
  };

  const handleEditNPC = (npc: NPC) => {
    setEditingNPC(npc);
    setNpcFormOpen(true);
  };

  const handleDeleteNPC = async (id: number) => {
    if (confirm('Are you sure you want to delete this NPC? All their relationships will also be removed.')) {
      await deleteNPC(id);
      if (selectedEntity?.entityType === 'npc' && selectedEntity?.id === id) {
        vizActions.select(null);
      }
    }
  };

  // PC CRUD handlers
  const handleAddPC = () => {
    setEditingPC(null);
    setPcFormOpen(true);
  };

  const handleEditPC = (pc: PC) => {
    setEditingPC(pc);
    setPcFormOpen(true);
  };

  const handleDeletePC = async (id: number) => {
    if (confirm('Are you sure you want to delete this character?')) {
      await deletePc(id);
      if (selectedEntity?.entityType === 'pc' && selectedEntity?.id === id) {
        vizActions.select(null);
      }
    }
  };

  const handleSaveNPC = useCallback(async (npcData: Omit<NPC, 'id'> | NPC) => {
    await saveNPC(npcData);
    await refreshOrganizations();
  }, [refreshOrganizations, saveNPC]);

  // Organization CRUD handlers
  const handleAddOrg = () => {
    setEditingOrg(null);
    setOrgFormOpen(true);
  };

  const handleEditOrg = (org: Organization) => {
    setEditingOrg(org);
    setOrgFormOpen(true);
  };

  const handleDeleteOrg = async (id: number) => {
    if (confirm('Are you sure you want to delete this organization?')) {
      await deleteOrganization(id);
      if (selectedEntity?.entityType === 'organization' && selectedEntity?.id === id) {
        vizActions.select(null);
      }
    }
  };

  // Handle edit/delete from the detail panel
  const handleEditEntity = () => {
    if (!selectedEntity) return;
    if (selectedEntity.entityType === 'npc') {
      const npc = npcs.find(n => n.id === selectedEntity.id);
      if (npc) handleEditNPC(npc);
    } else if (selectedEntity.entityType === 'pc') {
      const pc = pcs.find(p => p.id === selectedEntity.id);
      if (pc) handleEditPC(pc);
    } else if (selectedEntity.entityType === 'organization') {
      const org = organizations.find(o => o.id === selectedEntity.id);
      if (org) handleEditOrg(org);
    }
  };

  const handleDeleteEntity = () => {
    if (!selectedEntity) return;
    if (selectedEntity.entityType === 'npc') {
      handleDeleteNPC(selectedEntity.id);
    } else if (selectedEntity.entityType === 'pc') {
      handleDeletePC(selectedEntity.id);
    } else if (selectedEntity.entityType === 'organization') {
      handleDeleteOrg(selectedEntity.id);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/20 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="size-8 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!campaignId) {
    return <Navigate to="/relationship-manager" replace />;
  }

  return (
    <div className="h-screen overflow-hidden bg-gradient-to-br from-background via-background to-secondary/20 flex flex-col">
      {/* Decorative background */}
      <div className="fixed inset-0 opacity-5 pointer-events-none">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(circle at 2px 2px, currentColor 1px, transparent 0)`,
            backgroundSize: '40px 40px',
          }}
        />
      </div>

      <div className="container mx-auto py-8 px-4 relative flex flex-col flex-1 min-h-0">
        <Header
          breadcrumbs={[
            { label: "Relationship Manager", to: "/relationship-manager" },
            { label: campaign?.name || "Campaign" },
          ]}
        />

        {/* Top controls bar */}
        <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
          <h2 className="text-2xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            {campaign?.name || "Campaign"}
          </h2>

          <div className="flex items-center gap-3 flex-wrap">
            {error && (
              <span className="text-sm text-destructive">{error}</span>
            )}
            {loading && (
              <RefreshCw className="size-4 animate-spin text-muted-foreground" />
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={handleRefresh}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh"
            >
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>

            <RelationshipFilterPanel
              criteria={filters}
              onChange={vizActions.setFilters}
              onClearAll={vizActions.resetFilters}
            />
          </div>
        </div>

        {/* Main 3-column layout */}
        {!isAuthenticated ? (
          <div className="text-center py-20">
            <div className="bg-gradient-to-br from-card to-secondary/30 border border-primary/30 rounded-2xl p-12 max-w-md mx-auto shadow-xl">
              <div className="bg-gradient-to-br from-primary/20 to-accent/20 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
                <LogIn className="size-12 text-primary" />
              </div>
              <h3 className="text-2xl font-bold mb-3 text-primary">Sign In Required</h3>
              <p className="text-muted-foreground mb-6 leading-relaxed">
                Sign in to view and manage this campaign
              </p>
              <Button
                onClick={loginWithCognito}
                size="lg"
                className="bg-gradient-to-r from-primary to-accent hover:from-primary/90 hover:to-accent/90 shadow-lg"
              >
                <LogIn className="size-4 mr-2" />
                Sign In
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-4 flex-1 min-h-0">
            {/* LEFT SIDEBAR — entity list */}
            <div className="w-56 shrink-0 flex flex-col bg-card/50 border border-primary/20 rounded-2xl overflow-hidden">
              <div className="p-3 border-b border-primary/20">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={e => vizActions.setSearch(e.target.value)}
                    placeholder="Search..."
                    className="pl-8 h-8 text-sm bg-background/50 border-primary/20"
                  />
                </div>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-0.5">
                  {loading ? (
                    <div className="flex items-center justify-center py-8">
                      <RefreshCw className="size-5 animate-spin text-primary" />
                    </div>
                  ) : filteredEntities.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6 px-2">
                      {emptyReason === 'filtered-empty' ? 'No entities match your filters.' : 'No entities yet. Add NPCs, PCs, or factions to get started.'}
                    </p>
                  ) : (
                    filteredEntities.map(entity => {
                      const isSelected =
                        selectedEntity?.id === entity.id &&
                        selectedEntity?.entityType === entity.entityType;
                      const isNpc = entity.entityType === 'npc';
                      const isOrganization = entity.entityType === 'organization';
                      return (
                        <button
                          key={`${entity.entityType}-${entity.id}`}
                          onClick={() => vizActions.select(isSelected ? null : { id: entity.id, entityType: entity.entityType })}
                          className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                            isSelected
                              ? 'bg-primary/20 text-primary'
                              : 'hover:bg-primary/10 text-foreground'
                          }`}
                        >
                          {isNpc ? (
                            <Shield className={`size-3.5 shrink-0 ${isSelected ? 'text-primary' : 'text-primary/60'}`} />
                          ) : isOrganization ? (
                            <Building2 className={`size-3.5 shrink-0 ${isSelected ? 'text-sky-300' : 'text-sky-300/60'}`} />
                          ) : (
                            <User className={`size-3.5 shrink-0 ${isSelected ? 'text-green-400' : 'text-green-400/60'}`} />
                          )}
                          <span className="truncate">{entity.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </ScrollArea>

              {/* Add buttons + counts */}
              <div className="p-2 border-t border-primary/20 space-y-2">
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleAddNPC}
                    className="flex-1 h-7 text-xs border-primary/30 hover:bg-primary/10"
                  >
                    <Plus className="size-3 mr-1" />
                    NPC
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleAddPC}
                    className="flex-1 h-7 text-xs border-green-500/30 hover:bg-green-500/10 text-green-400"
                  >
                    <Plus className="size-3 mr-1" />
                    PC
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleAddOrg}
                    className="flex-1 h-7 text-xs border-sky-500/30 hover:bg-sky-500/10 text-sky-300"
                  >
                    <Plus className="size-3 mr-1" />
                    Org
                  </Button>
                </div>
                <div className="flex gap-2 text-xs text-muted-foreground px-1">
                  <span>{npcs.length} NPCs</span>
                  <span>·</span>
                  <span>{pcs.length} PCs</span>
                  <span>·</span>
                  <span>{organizationEntities.length} Orgs</span>
                </div>
              </div>
            </div>

            {/* CENTER — graph / matrix / hierarchy / analytics */}
            <div className="flex-1 flex flex-col min-w-0 gap-2">
              {warnings.length > 0 && (
                <div role="alert" className="text-xs rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-200 px-3 py-1.5">
                  {warnings.length} relationship{warnings.length === 1 ? '' : 's'} reference missing entities and {warnings.length === 1 ? 'was' : 'were'} skipped.
                </div>
              )}
              <Tabs
                value={viz.viewMode}
                onValueChange={value => vizActions.setViewMode(value as ViewMode)}
                className="flex-1 min-h-0"
              >
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="graph">Graph View</TabsTrigger>
                  <TabsTrigger value="matrix">Matrix</TabsTrigger>
                  <TabsTrigger value="hierarchy">Hierarchy</TabsTrigger>
                  <TabsTrigger value="analytics">Analytics</TabsTrigger>
                </TabsList>

                {/* The graph stays mounted so layout positions survive tab switches. */}
                <TabsContent value="graph" forceMount className="flex-1 min-h-0 flex-col gap-2 data-[state=active]:flex hidden">
                  <div ref={canvasContainerRef} className="flex-1 min-h-0 overflow-hidden">
                    {viewState ?? (
                      <EntityGraph
                        model={graphModel}
                        knownEntityKeys={knownEntityKeys}
                        selectedKey={selectedKey}
                        onNodeClick={entity => vizActions.toggleSelect({ id: entity.id, entityType: entity.entityType })}
                        onToggleOrganization={vizActions.toggleOrganizationCollapsed}
                        onCollapseAll={() => vizActions.setCollapsedOrganizations(organizationKeys)}
                        onExpandAll={() => vizActions.setCollapsedOrganizations([])}
                        zoomTier={viz.zoomTier}
                        onZoomTierChange={vizActions.setZoomTier}
                        width={canvasSize.width}
                        height={canvasSize.height}
                      />
                    )}
                  </div>
                  <GraphTextSummary model={graphModel} selectedKey={selectedKey} />
                  <GraphLegend
                    items={relationshipLegend}
                    activeTypes={filters.relationshipTypes}
                    onToggleTypes={types => vizActions.setFilters({
                      relationshipTypes: types.every(type => filters.relationshipTypes.includes(type))
                        ? filters.relationshipTypes.filter(type => !types.includes(type))
                        : [...new Set([...filters.relationshipTypes, ...types])],
                    })}
                  />
                </TabsContent>

                <TabsContent value="matrix" className="flex-1 min-h-0">
                  {viewState ?? <RelationshipMatrix model={fullModel} selectedKey={selectedKey} onSelect={selectFromView} />}
                </TabsContent>

                <TabsContent value="hierarchy" className="flex-1 min-h-0">
                  {viewState ?? (
                    <OrganizationHierarchy
                      model={fullModel}
                      collapsedOrganizations={viz.collapsedOrganizations}
                      selectedKey={selectedKey}
                      onSelect={selectFromView}
                      onToggleOrganization={vizActions.toggleOrganizationCollapsed}
                    />
                  )}
                </TabsContent>

                <TabsContent value="analytics" className="flex-1 min-h-0 flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground" role="status">
                    {activeFilterDescriptions.length > 0
                      ? `Metrics reflect the active filters (${activeFilterDescriptions.length}).`
                      : 'Metrics reflect the whole campaign.'}
                  </p>
                  <CampaignAnalyticsPanel
                    npcs={analyticsData.npcs}
                    pcs={analyticsData.pcs}
                    organizations={analyticsData.organizations}
                    relationships={analyticsData.relationships}
                  />
                </TabsContent>
              </Tabs>
            </div>

            {/* RIGHT SIDEBAR — entity detail + actions */}
            <div className="w-72 shrink-0 bg-card/50 border border-primary/20 rounded-2xl overflow-hidden flex flex-col min-h-0">
              <div className="flex-1 min-h-0">
                <EntityDetailPanel
                  entity={selectedEntity}
                  relationships={allRelationships}
                  allEntities={entities}
                  onAddRelationship={addRelationship}
                  onDeleteRelationship={deleteRelationship}
                  onUpdateRelationship={updateRelationship}
                />
              </div>
              {/* Edit/Delete actions for selected entity */}
              {selectedEntity && !(selectedEntity.entityType === 'organization' && selectedEntity.isSynthetic) && (
                <div className="p-3 border-t border-primary/20 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleEditEntity}
                    className="flex-1 hover:bg-primary/10 hover:border-primary/50"
                  >
                    <Pencil className="size-3 mr-1" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDeleteEntity}
                    className="hover:bg-destructive/10 hover:border-destructive/50 hover:text-destructive"
                    aria-label="Delete entity"
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Form Modals */}
      {Number.isFinite(campaignId) && (
        <NPCForm
          open={npcFormOpen}
          onOpenChange={setNpcFormOpen}
          onSave={handleSaveNPC}
          editingNPC={editingNPC}
          campaignId={campaignId as number}
        />
      )}
      {Number.isFinite(campaignId) && (
        <PCForm
          open={pcFormOpen}
          onOpenChange={setPcFormOpen}
          onSave={savePc}
          editingPC={editingPC}
          campaignId={campaignId as number}
        />
      )}
      <OrganizationForm
        open={orgFormOpen}
        onOpenChange={setOrgFormOpen}
        onSave={saveOrganization}
        editingOrganization={editingOrg}
      />
    </div>
  );
}
