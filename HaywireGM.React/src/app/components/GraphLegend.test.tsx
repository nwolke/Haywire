import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GraphLegend } from '@/app/components/GraphLegend';

describe('GraphLegend', () => {
  it('toggles the raw relationship types represented by display groups', async () => {
    const onToggleTypes = vi.fn();
    render(
      <GraphLegend
        items={[
          { type: 'membership', filterTypes: ['member'], color: '#0ea5e9', label: 'Membership' },
          { type: 'other', filterTypes: ['legacy-link'], color: '#6b7280', label: 'Other' },
        ]}
        activeTypes={['member']}
        onToggleTypes={onToggleTypes}
      />,
    );
    expect(screen.getByRole('button', { name: 'Filter by Membership' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Filter by Other' }));
    expect(onToggleTypes).toHaveBeenCalledWith(['legacy-link']);
  });

  it('disables display groups that have no matching raw types', () => {
    render(
      <GraphLegend
        items={[{ type: 'other', filterTypes: [], color: '#6b7280', label: 'Other' }]}
        onToggleTypes={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Filter by Other' })).toHaveProperty('disabled', true);
  });
});
