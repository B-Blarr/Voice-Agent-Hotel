import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

function renderHome() {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe('HomePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the prices from the API under the rooms', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json([
          { code: 'einzelzimmer', price_from: 89 },
          { code: 'doppelzimmer', price_from: 99 },
          { code: 'suite', price_from: 179 },
        ]),
      ),
    );
    renderHome();

    expect(
      await screen.findByRole('link', { name: /Doppelzimmer ab 99\s€ pro Nacht/ }),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/public/rooms/', expect.anything());
  });

  it('shows the meeting rooms with a button that calls Nina', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    vi.stubEnv('VITE_PHONE_NUMBER', '05352 123456');
    renderHome();

    const meetings = screen.getByRole('region', { name: 'Tagen am Waldrand' });
    expect(within(meetings).getByText('bis 50 Personen')).toBeInTheDocument();
    expect(within(meetings).getByRole('link', { name: 'Nina anrufen' })).toHaveAttribute(
      'href',
      'tel:+495352123456',
    );
    expect(await screen.findByRole('link', { name: 'Suite' })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('leaves out the call button when the build has no number', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    vi.stubEnv('VITE_PHONE_NUMBER', '');
    renderHome();

    const meetings = screen.getByRole('region', { name: 'Tagen am Waldrand' });
    expect(within(meetings).queryByRole('link')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Suite' })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('still shows the rooms when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderHome();

    expect(await screen.findByRole('link', { name: 'Suite' })).toBeInTheDocument();
    expect(screen.queryByText(/^ab /)).not.toBeInTheDocument();
  });
});
