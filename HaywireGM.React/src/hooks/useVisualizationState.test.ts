import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createInitialVisualizationState,
  useVisualizationState,
  visualizationReducer,
  visualizationStorageKey,
} from '@/hooks/useVisualizationState';

describe('visualizationReducer', () => {
  it('toggles selection and keeps it across filter changes', () => {
    let state = createInitialVisualizationState();
    state = visualizationReducer(state, { type: 'toggleSelect', entity: { entityType: 'npc', id: 1 } });
    state = visualizationReducer(state, { type: 'toggleEntityType', entityType: 'pc' });
    state = visualizationReducer(state, { type: 'toggleOrganizationCollapsed', organization: { entityType: 'organization', id: 9 } });
    expect(state.selected).toEqual({ entityType: 'npc', id: 1 });
    expect(state.collapsedOrganizations).toEqual(['organization:9']);
    state = visualizationReducer(state, { type: 'toggleSelect', entity: { entityType: 'npc', id: 1 } });
    expect(state.selected).toBeNull();
  });

  it('resetFilters restores defaults but keeps selection and view', () => {
    let state = createInitialVisualizationState();
    state = visualizationReducer(state, { type: 'select', entity: { entityType: 'pc', id: 2 } });
    state = visualizationReducer(state, { type: 'setViewMode', viewMode: 'analytics' });
    state = visualizationReducer(state, { type: 'setFilters', patch: { perspective: 'pc' } });
    state = visualizationReducer(state, { type: 'setSearch', search: 'abc' });
    state = visualizationReducer(state, { type: 'resetFilters' });
    expect(state.filters.perspective).toBe('all');
    expect(state.search).toBe('');
    expect(state.selected).toEqual({ entityType: 'pc', id: 2 });
    expect(state.viewMode).toBe('analytics');
  });
});

describe('useVisualizationState persistence', () => {
  beforeEach(() => localStorage.clear());

  it('persists filters per campaign without selection', () => {
    const { result } = renderHook(() => useVisualizationState(7));
    act(() => {
      result.current.actions.setFilters({ perspective: 'npc' });
      result.current.actions.select({ entityType: 'npc', id: 1 });
    });
    const stored = JSON.parse(localStorage.getItem(visualizationStorageKey(7))!);
    expect(stored.filters.perspective).toBe('npc');
    expect(stored.selected).toBeUndefined();

    const reloaded = renderHook(() => useVisualizationState(7));
    expect(reloaded.result.current.state.filters.perspective).toBe('npc');
    expect(reloaded.result.current.state.selected).toBeNull();
  });

  it('falls back to defaults on corrupt storage and does not leak across campaigns', () => {
    localStorage.setItem(visualizationStorageKey(1), '{not json');
    const { result, rerender } = renderHook(({ id }) => useVisualizationState(id), { initialProps: { id: 1 } });
    expect(result.current.state.filters.perspective).toBe('all');
    act(() => result.current.actions.setFilters({ perspective: 'pc' }));
    rerender({ id: 2 });
    expect(result.current.state.filters.perspective).toBe('all');
    expect(JSON.parse(localStorage.getItem(visualizationStorageKey(2)) ?? '{"filters":{"perspective":"all"}}').filters.perspective).toBe('all');
  });
});
