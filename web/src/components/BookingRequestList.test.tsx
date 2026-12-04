import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BookingRequest } from '../types';
import { BookingRequestList } from './BookingRequestList';

const OPEN_REQUEST: BookingRequest = {
  id: 7,
  category: 'doppelzimmer',
  arrival: '2027-11-19',
  departure: '2027-11-21',
  adults: 2,
  children: 0,
  babies: 0,
  separate_beds: false,
  accessible: false,
  name: 'Anna Beispiel',
  phone: '+49 000 0000001',
  email: null,
  wishes: null,
  status: 'offen',
};

describe('BookingRequestList', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows an error when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    render(<BookingRequestList onSessionExpired={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Die Buchungsanfragen konnten nicht geladen werden.',
    );
    expect(screen.queryByText('Die Buchungsanfragen werden geladen')).not.toBeInTheDocument();
  });

  it('shows an error and unlocks the buttons when a status change cannot be sent', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json([OPEN_REQUEST]))
        .mockRejectedValueOnce(new TypeError('Failed to fetch')),
    );
    render(<BookingRequestList onSessionExpired={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Bestätigen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Der Status konnte nicht geändert werden.',
    );
    expect(screen.getByRole('button', { name: 'Bestätigen' })).toBeEnabled();
  });
});
