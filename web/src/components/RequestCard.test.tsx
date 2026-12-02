import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BookingRequest } from '../types';
import { RequestCard } from './RequestCard';

const OPEN_REQUEST: BookingRequest = {
  id: 7,
  category: 'doppelzimmer',
  arrival: '2027-11-19',
  departure: '2027-11-21',
  adults: 2,
  children: 1,
  babies: 0,
  separate_beds: false,
  accessible: true,
  name: 'Anna Beispiel',
  phone: '+49 000 0000001',
  email: null,
  wishes: 'Waldblick',
  status: 'offen',
};

describe('RequestCard', () => {
  it('shows the guest, the dates and the room', () => {
    render(<RequestCard request={OPEN_REQUEST} isPending={false} onStatusChange={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Anna Beispiel' })).toBeInTheDocument();
    expect(screen.getByText('19.11.2027 bis 21.11.2027')).toBeInTheDocument();
    expect(screen.getByText(/Doppelzimmer, 2 Erwachsene, 1 Kind/)).toBeInTheDocument();
    expect(screen.getByText('Barrierefrei')).toBeInTheDocument();
    expect(screen.queryByText('Getrennte Betten')).not.toBeInTheDocument();
  });

  it('confirms an open request', async () => {
    const onStatusChange = vi.fn();
    render(
      <RequestCard request={OPEN_REQUEST} isPending={false} onStatusChange={onStatusChange} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Bestätigen' }));

    expect(onStatusChange).toHaveBeenCalledWith(7, 'bestaetigt');
  });

  it('declines an open request', async () => {
    const onStatusChange = vi.fn();
    render(
      <RequestCard request={OPEN_REQUEST} isPending={false} onStatusChange={onStatusChange} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Ablehnen' }));

    expect(onStatusChange).toHaveBeenCalledWith(7, 'abgelehnt');
  });

  it('only offers to reopen a request that is no longer open', async () => {
    const onStatusChange = vi.fn();
    render(
      <RequestCard
        request={{ ...OPEN_REQUEST, status: 'bestaetigt' }}
        isPending={false}
        onStatusChange={onStatusChange}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Bestätigen' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Wieder öffnen' }));

    expect(onStatusChange).toHaveBeenCalledWith(7, 'offen');
  });

  it('disables its buttons while the status changes', () => {
    render(<RequestCard request={OPEN_REQUEST} isPending onStatusChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Bestätigen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ablehnen' })).toBeDisabled();
  });

  it('shows contact and wishes only after a click', async () => {
    render(<RequestCard request={OPEN_REQUEST} isPending={false} onStatusChange={vi.fn()} />);

    expect(screen.queryByText('Waldblick')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Kontakt und Wünsche anzeigen' }));

    expect(screen.getByRole('link', { name: '+49 000 0000001' })).toHaveAttribute(
      'href',
      'tel:+49 000 0000001',
    );
    expect(screen.getByText('Waldblick')).toBeInTheDocument();
  });
});
