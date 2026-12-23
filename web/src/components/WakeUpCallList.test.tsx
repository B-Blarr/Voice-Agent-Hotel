import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WakeUpCall } from '../types';
import { WakeUpCallList } from './WakeUpCallList';

const NOW = new Date('2026-12-23T06:00:00Z');

function wakeUpCall(changes: Partial<WakeUpCall>): WakeUpCall {
  return {
    id: 1,
    created_at: '2026-12-22T20:00:00Z',
    room: '204',
    last_name: 'Müller',
    wake_up_at: '2026-12-23T06:30:00Z',
    room_occupied: true,
    nina_calls: false,
    attempts: 0,
    status: 'offen',
    ...changes,
  };
}

function answer(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

async function renderList(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  await act(async () => {
    render(<WakeUpCallList onSessionExpired={vi.fn()} />);
  });
}

async function clickOnCard(name: string) {
  await act(async () => {
    fireEvent.click(within(screen.getByRole('article')).getByRole('button', { name }));
  });
}

describe('WakeUpCallList', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows time, room and name', async () => {
    await renderList(vi.fn().mockResolvedValue(answer([wakeUpCall({})])));

    const card = within(screen.getByRole('article'));
    expect(card.getByRole('heading')).toHaveTextContent('Mi., 23.12.2026, 07:30 Uhr');
    expect(card.getByText('Zimmer 204')).toBeInTheDocument();
    expect(card.getByText(/Müller/)).toBeInTheDocument();
    expect(card.queryByText('Überfällig')).not.toBeInTheDocument();
    expect(card.queryByText(/nicht belegt/)).not.toBeInTheDocument();
  });

  it('points out a room that is not occupied', async () => {
    await renderList(vi.fn().mockResolvedValue(answer([wakeUpCall({ room_occupied: false })])));

    expect(screen.getByText(/laut Belegung nicht belegt/)).toBeInTheDocument();
  });

  it('marks an open call as overdue, but not one that is done', async () => {
    const past = '2026-12-23T05:30:00Z';
    await renderList(
      vi
        .fn()
        .mockResolvedValue(
          answer([
            wakeUpCall({ id: 1, wake_up_at: past }),
            wakeUpCall({ id: 2, wake_up_at: past, status: 'erledigt' }),
          ]),
        ),
    );

    expect(screen.getAllByText('Überfällig')).toHaveLength(1);
  });

  it('says who makes the call and does not mark it as overdue while Nina is trying', async () => {
    await renderList(
      vi
        .fn()
        .mockResolvedValue(
          answer([
            wakeUpCall({ nina_calls: true, attempts: 1, wake_up_at: '2026-12-23T05:58:00Z' }),
          ]),
        ),
    );

    expect(screen.getByText('Nina ruft an, Versuch 1 von 2')).toBeInTheDocument();
    expect(screen.queryByText('Überfällig')).not.toBeInTheDocument();
  });

  it('loads new calls every minute', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(answer([]))
      .mockResolvedValueOnce(answer([wakeUpCall({})]));
    await renderList(fetchMock);
    expect(screen.getByText('Es gibt keine Weckrufe')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(screen.getByRole('article')).toBeInTheDocument();
  });

  it('removes a call from the list once it is done', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(answer([wakeUpCall({})]))
      .mockResolvedValueOnce(answer(wakeUpCall({ status: 'erledigt' })));
    await renderList(fetchMock);
    await clickOnCard('Erledigt');
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/wake-up-calls/1/',
      expect.objectContaining({ method: 'PATCH', body: '{"status":"erledigt"}' }),
    );
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText('Weckruf für Zimmer 204 erledigt.')).toBeInTheDocument();
  });

  it('explains why a cancelled call cannot be reopened and keeps it in the list', async () => {
    await renderList(
      vi
        .fn()
        .mockResolvedValueOnce(answer([wakeUpCall({ status: 'storniert' })]))
        .mockResolvedValueOnce(answer({ detail: 'x' }, 409)),
    );
    await clickOnCard('Wieder öffnen');

    expect(screen.getByRole('alert')).toHaveTextContent('schon einen neuen Weckruf');
    expect(screen.getByRole('article')).toBeInTheDocument();
  });

  it('shows an error when the server cannot be reached', async () => {
    await renderList(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Die Weckrufe konnten nicht geladen werden.',
    );
  });
});
