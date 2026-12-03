import { useEffect, useMemo, useReducer, useRef } from 'react';
import type { EntityType } from '@/types/entity';
import type {
  EntityRef,
  RelationshipFilterCriteria,
  ViewMode,
  ZoomTier,
} from '@/types/visualization';
import { createDefaultFilterCriteria, toEntityKey } from '@/types/visualization';

/**
 * Transient visualization exploration state (Story 2.1): selection, filters,
 * collapsed organizations, active view and zoom tier. Kept separate from
 * durable campaign data. Selection and search are in-memory only; filters,
 * view, zoom and collapsed organizations persist per campaign.
 */
export interface VisualizationState {
  /** Campaign this state belongs to; guards persistence while switching campaigns. */
  campaignId: number | undefined;
  selected: EntityRef | null;
  search: string;
  filters: RelationshipFilterCriteria;
  collapsedOrganizations: string[];
  viewMode: ViewMode;
  zoomTier: ZoomTier;
}

export type VisualizationAction =
  | { type: 'hydrate'; state: VisualizationState }
  | { type: 'select'; entity: EntityRef | null }
  | { type: 'toggleSelect'; entity: EntityRef }
  | { type: 'setSearch'; search: string }
  | { type: 'setFilters'; patch: Partial<RelationshipFilterCriteria> }
  | { type: 'toggleEntityType'; entityType: EntityType }
  | { type: 'resetFilters' }
  | { type: 'toggleOrganizationCollapsed'; organization: EntityRef }
  | { type: 'setCollapsedOrganizations'; keys: string[] }
  | { type: 'setViewMode'; viewMode: ViewMode }
  | { type: 'setZoomTier'; zoomTier: ZoomTier };

const VIEW_MODES: ViewMode[] = ['graph', 'matrix', 'hierarchy', 'analytics'];
const ZOOM_TIERS: ZoomTier[] = ['overview', 'mid-detail', 'detail'];
const PERSPECTIVES = ['all', 'pc', 'npc', 'organization'];

export function createInitialVisualizationState(campaignId?: number): VisualizationState {
  return {
    campaignId,
    selected: null,
    search: '',
    filters: createDefaultFilterCriteria(),
    collapsedOrganizations: [],
    viewMode: 'graph',
    zoomTier: 'detail',
  };
}

export function visualizationReducer(state: VisualizationState, action: VisualizationAction): VisualizationState {
  switch (action.type) {
    case 'hydrate':
      return action.state;
    case 'select':
      return { ...state, selected: action.entity };
    case 'toggleSelect': {
      const same = state.selected && toEntityKey(state.selected) === toEntityKey(action.entity);
      return { ...state, selected: same ? null : action.entity };
    }
    case 'setSearch':
      return { ...state, search: action.search };
    case 'setFilters':
      return { ...state, filters: { ...state.filters, ...action.patch } };
    case 'toggleEntityType': {
      const types = state.filters.entityTypes;
      const next = types.includes(action.entityType)
        ? types.filter(t => t !== action.entityType)
        : [...types, action.entityType];
      return { ...state, filters: { ...state.filters, entityTypes: next } };
    }
    case 'resetFilters':
      return { ...state, search: '', filters: createDefaultFilterCriteria() };
    case 'toggleOrganizationCollapsed': {
      const key = toEntityKey(action.organization);
      const collapsed = state.collapsedOrganizations.includes(key)
        ? state.collapsedOrganizations.filter(k => k !== key)
        : [...state.collapsedOrganizations, key];
      return { ...state, collapsedOrganizations: collapsed };
    }
    case 'setCollapsedOrganizations':
      return { ...state, collapsedOrganizations: [...new Set(action.keys)] };
    case 'setViewMode':
      return { ...state, viewMode: action.viewMode };
    case 'setZoomTier':
      return { ...state, zoomTier: action.zoomTier };
  }
}

type PersistedState = Pick<VisualizationState, 'filters' | 'collapsedOrganizations' | 'viewMode' | 'zoomTier'>;

export const visualizationStorageKey = (campaignId: number) => `haywire:visualization:${campaignId}`;

const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Reads persisted state defensively; anything malformed falls back to defaults. */
export function loadVisualizationState(campaignId: number | undefined): VisualizationState {
  const initial = createInitialVisualizationState(campaignId);
  if (campaignId === undefined || typeof localStorage === 'undefined') return initial;
  try {
    const raw = localStorage.getItem(visualizationStorageKey(campaignId));
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<PersistedState> & { filters?: Partial<RelationshipFilterCriteria> };
    const f: Partial<RelationshipFilterCriteria> = parsed.filters ?? {};
    const entityTypes = stringArray(f.entityTypes).filter((t): t is EntityType =>
      t === 'npc' || t === 'pc' || t === 'organization');
    return {
      ...initial,
      filters: {
        entityTypes: Array.isArray(f.entityTypes) ? entityTypes : initial.filters.entityTypes,
        relationshipTypes: stringArray(f.relationshipTypes),
        categories: stringArray(f.categories) as RelationshipFilterCriteria['categories'],
        perspective: PERSPECTIVES.includes(f.perspective as string)
          ? (f.perspective as RelationshipFilterCriteria['perspective'])
          : initial.filters.perspective,
        includeInferredMemberships: typeof f.includeInferredMemberships === 'boolean'
          ? f.includeInferredMemberships
          : initial.filters.includeInferredMemberships,
        includeIsolatedEntities: typeof f.includeIsolatedEntities === 'boolean'
          ? f.includeIsolatedEntities
          : initial.filters.includeIsolatedEntities,
      },
      collapsedOrganizations: stringArray(parsed.collapsedOrganizations),
      viewMode: VIEW_MODES.includes(parsed.viewMode as ViewMode) ? (parsed.viewMode as ViewMode) : initial.viewMode,
      zoomTier: ZOOM_TIERS.includes(parsed.zoomTier as ZoomTier) ? (parsed.zoomTier as ZoomTier) : initial.zoomTier,
    };
  } catch {
    return initial;
  }
}

export function useVisualizationState(campaignId: number | undefined) {
  const [state, dispatch] = useReducer(visualizationReducer, campaignId, loadVisualizationState);

  // Re-hydrate when navigating between campaigns (initial load is handled by the reducer initializer).
  const loadedCampaignId = useRef(campaignId);
  useEffect(() => {
    if (loadedCampaignId.current === campaignId) return;
    loadedCampaignId.current = campaignId;
    dispatch({ type: 'hydrate', state: loadVisualizationState(campaignId) });
  }, [campaignId]);

  useEffect(() => {
    if (campaignId === undefined || state.campaignId !== campaignId || typeof localStorage === 'undefined') return;
    const persisted: PersistedState = {
      filters: state.filters,
      collapsedOrganizations: state.collapsedOrganizations,
      viewMode: state.viewMode,
      zoomTier: state.zoomTier,
    };
    try {
      localStorage.setItem(visualizationStorageKey(campaignId), JSON.stringify(persisted));
    } catch {
      // Storage may be full or unavailable; persistence is best-effort.
    }
  }, [campaignId, state.campaignId, state.filters, state.collapsedOrganizations, state.viewMode, state.zoomTier]);

  const actions = useMemo(() => ({
    select: (entity: EntityRef | null) => dispatch({ type: 'select', entity }),
    toggleSelect: (entity: EntityRef) => dispatch({ type: 'toggleSelect', entity }),
    setSearch: (search: string) => dispatch({ type: 'setSearch', search }),
    setFilters: (patch: Partial<RelationshipFilterCriteria>) => dispatch({ type: 'setFilters', patch }),
    toggleEntityType: (entityType: EntityType) => dispatch({ type: 'toggleEntityType', entityType }),
    resetFilters: () => dispatch({ type: 'resetFilters' }),
    toggleOrganizationCollapsed: (organization: EntityRef) =>
      dispatch({ type: 'toggleOrganizationCollapsed', organization }),
    setCollapsedOrganizations: (keys: string[]) => dispatch({ type: 'setCollapsedOrganizations', keys }),
    setViewMode: (viewMode: ViewMode) => dispatch({ type: 'setViewMode', viewMode }),
    setZoomTier: (zoomTier: ZoomTier) => dispatch({ type: 'setZoomTier', zoomTier }),
  }), []);

  return { state, actions };
}

export type VisualizationActions = ReturnType<typeof useVisualizationState>['actions'];
