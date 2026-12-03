import { Filter } from 'lucide-react';
import type { EntityType } from '@/types/entity';
import type {
  RelationshipCategory,
  RelationshipFilterCriteria,
  RelationshipPerspective,
} from '@/types/visualization';
import { listKnownRelationshipTypes } from '@/domain/relationshipMetadata';
import { countActiveFilters } from '@/domain/visualizationFilters';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Label } from '@/app/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/app/components/ui/radio-group';

const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: 'npc', label: 'NPCs' },
  { value: 'pc', label: 'PCs' },
  { value: 'organization', label: 'Organizations' },
];

const CATEGORIES: { value: RelationshipCategory; label: string }[] = [
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'professional', label: 'Professional' },
  { value: 'familial', label: 'Familial' },
  { value: 'membership', label: 'Membership' },
  { value: 'neutral', label: 'Neutral' },
];

const PERSPECTIVES: { value: RelationshipPerspective; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pc', label: 'PC-centric' },
  { value: 'npc', label: 'NPC-centric' },
  { value: 'organization', label: 'Organization-centric' },
];

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter(v => v !== value) : [...list, value];

interface RelationshipFilterPanelProps {
  criteria: RelationshipFilterCriteria;
  onChange: (patch: Partial<RelationshipFilterCriteria>) => void;
  onClearAll: () => void;
}

function CheckRow({ id, label, checked, onChange }: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={value => onChange(value === true)} />
      <Label htmlFor={id} className="text-sm font-normal cursor-pointer">{label}</Label>
    </div>
  );
}

export function RelationshipFilterPanel({ criteria, onChange, onClearAll }: RelationshipFilterPanelProps) {
  const activeCount = countActiveFilters(criteria);
  const hasHiddenTypes = criteria.entityTypes.length === 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Filters, ${activeCount} active`}
          className="border-primary/30 hover:bg-primary/10"
        >
          <Filter className="size-3 mr-1" />
          Filters
          {activeCount > 0 && (
            <span className="ml-1.5 rounded-full bg-primary/80 px-1.5 text-xs text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-h-[70vh] overflow-y-auto space-y-4" aria-label="Relationship filters">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">{activeCount} active {activeCount === 1 ? 'filter' : 'filters'}</h3>
          <Button size="sm" variant="ghost" onClick={onClearAll} disabled={activeCount === 0}>
            Clear All
          </Button>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase text-muted-foreground mb-1">Entity types</legend>
          {ENTITY_TYPES.map(({ value, label }) => (
            <CheckRow
              key={value}
              id={`filter-entity-${value}`}
              label={label}
              checked={criteria.entityTypes.includes(value)}
              onChange={() => onChange({ entityTypes: toggle(criteria.entityTypes, value) })}
            />
          ))}
          {hasHiddenTypes && (
            <p className="text-xs text-muted-foreground">No entity types selected, so nothing will be shown.</p>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase text-muted-foreground mb-1">Perspective</legend>
          <RadioGroup
            value={criteria.perspective}
            onValueChange={value => onChange({ perspective: value as RelationshipPerspective })}
            aria-label="Perspective"
          >
            {PERSPECTIVES.map(({ value, label }) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={`filter-perspective-${value}`} />
                <Label htmlFor={`filter-perspective-${value}`} className="text-sm font-normal cursor-pointer">{label}</Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase text-muted-foreground mb-1">Categories</legend>
          {CATEGORIES.map(({ value, label }) => (
            <CheckRow
              key={value}
              id={`filter-category-${value}`}
              label={label}
              checked={criteria.categories.includes(value)}
              onChange={() => onChange({ categories: toggle(criteria.categories, value) })}
            />
          ))}
          <p className="text-xs text-muted-foreground">Leave all unchecked to show every category.</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase text-muted-foreground mb-1">Relationship types</legend>
          {listKnownRelationshipTypes().map(entry => (
            <CheckRow
              key={entry.type}
              id={`filter-type-${entry.type}`}
              label={entry.label}
              checked={criteria.relationshipTypes.includes(entry.type)}
              onChange={() => onChange({ relationshipTypes: toggle(criteria.relationshipTypes, entry.type) })}
            />
          ))}
          <p className="text-xs text-muted-foreground">Leave all unchecked to show every type.</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase text-muted-foreground mb-1">Display</legend>
          <CheckRow
            id="filter-inferred"
            label="Show inferred memberships"
            checked={criteria.includeInferredMemberships}
            onChange={checked => onChange({ includeInferredMemberships: checked })}
          />
          <CheckRow
            id="filter-isolated"
            label="Show isolated entities"
            checked={criteria.includeIsolatedEntities}
            onChange={checked => onChange({ includeIsolatedEntities: checked })}
          />
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
