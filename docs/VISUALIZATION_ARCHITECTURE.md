# Relationship Visualization Architecture

## Data flow

`useCampaignRelationshipData` → `buildCampaignDataset` → `filterCampaignData` → `buildGraphViewModel` → views.

`CampaignPage` owns state (`useVisualizationState`, persisted per campaign in `localStorage` under `haywire:visualization:<id>`; selection and search are not persisted). Every view (graph, matrix, hierarchy, analytics) consumes the same `GraphModel`, so filters and selection stay in sync.

## Concepts

- **Social relationships** are edges between entities. Parallel relationships for a pair are stacked into one edge.
- **Membership** (entity → organization) is containment: shown as badges and cluster containers, never as force edges.
- **Membership precedence:** explicit membership wins over inferred (legacy `faction` text). Inferred memberships are read-only (`isDerived`) and use synthetic organization IDs (negative).
- **Entity keys** are `type:id`, since numeric IDs overlap across entity types.
- **Attitude aggregation:** largest magnitude wins; negative wins ties.

## Filters

Entity types, relationship categories, attitude range, organizations, and search (debounced 200 ms). Filtered-out entities disappear with their edges; empty results show a distinct "filtered empty" state.

## Collapse

An organization can be collapsed. A member is hidden only if all of its organizations are collapsed; selected entities are never hidden. Edges of hidden members are rerouted to the organization and marked `summarized`.

## Semantic zoom

`overview` (<0.6): PCs and organizations. `mid-detail` (<1): plus connected NPCs. `detail`: everything, badges and edge detail. Selection is always pinned visible.

## Visual encoding

Shape: circle (NPC), diamond (PC), hexagon (organization). Edge color/width reflect attitude; category is also encoded by line dash so it is not color-only. A text summary (`GraphTextSummary`) provides a non-visual alternative.

## Known limitations

- Layout positions are not persisted (issue #165).
- Matrix is capped at 40 entities.

## Recommended backend improvements

- A single endpoint returning NPCs, PCs, organizations, memberships, and relationships for a campaign.
- Server-side membership relationships for faction text (removes client inference).
- Return stable IDs and `updatedAt` for cache invalidation.
- Persist layout/visualization preferences per campaign and user.
