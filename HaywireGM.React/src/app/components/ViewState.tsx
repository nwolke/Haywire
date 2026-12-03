import { AlertTriangle, FilterX, Loader2, Users } from 'lucide-react';
import { Button } from '@/app/components/ui/button';

export type ViewStateKind = 'loading' | 'empty' | 'filtered-empty' | 'error';

interface ViewStateProps {
  kind: ViewStateKind;
  /** Active filter descriptions, shown for `filtered-empty`. */
  activeFilters?: string[];
  errorMessage?: string | null;
  onRetry?: () => void;
  onReset?: () => void;
}

/** Shared loading / empty / filtered-empty / error panel for Graph, Matrix and Hierarchy views (Story 2.3). */
export function ViewState({ kind, activeFilters = [], errorMessage, onRetry, onReset }: ViewStateProps) {
  const shell = 'flex items-center justify-center h-full bg-gradient-to-br from-card to-secondary/30 rounded-2xl border border-primary/30';

  if (kind === 'loading') {
    return (
      <div className={shell} role="status" aria-live="polite">
        <div className="text-center p-8">
          <Loader2 className="size-10 mx-auto mb-4 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading campaign…</p>
        </div>
      </div>
    );
  }

  if (kind === 'error') {
    return (
      <div className={shell} role="alert">
        <div className="text-center p-8 space-y-3">
          <AlertTriangle className="size-12 mx-auto text-destructive/70" />
          <p className="text-muted-foreground text-lg">Something went wrong loading this campaign.</p>
          {errorMessage && <p className="text-sm text-destructive">{errorMessage}</p>}
          <div className="flex justify-center gap-2">
            {onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
            {onReset && <Button size="sm" variant="outline" onClick={onReset}>Reset filters</Button>}
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'filtered-empty') {
    return (
      <div className={shell}>
        <div className="text-center p-8 space-y-3">
          <FilterX className="size-12 mx-auto text-accent/60" />
          <p className="text-muted-foreground text-lg">No entities match the current filters.</p>
          {activeFilters.length > 0 && (
            <ul className="text-sm text-muted-foreground">
              {activeFilters.map(filter => <li key={filter}>{filter}</li>)}
            </ul>
          )}
          {onReset && <Button size="sm" onClick={onReset}>Reset filters</Button>}
        </div>
      </div>
    );
  }

  return (
    <div className={shell}>
      <div className="text-center p-8">
        <Users className="size-16 mx-auto mb-4 text-primary/50" />
        <p className="text-muted-foreground text-lg">No entities to visualize yet.</p>
        <p className="text-sm text-muted-foreground mt-2">Add NPCs, PCs, and organizations to see the web!</p>
      </div>
    </div>
  );
}
