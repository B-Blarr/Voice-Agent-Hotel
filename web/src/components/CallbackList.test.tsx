import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CallbackList } from './CallbackList';

describe('CallbackList', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows an error when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    render(<CallbackList onSessionExpired={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Die Rückrufe konnten nicht geladen werden.',
    );
  });
});
