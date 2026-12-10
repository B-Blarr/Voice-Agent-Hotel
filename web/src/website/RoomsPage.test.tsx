import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomsPage } from './RoomsPage';
import { isoDate } from './stay';

const ROOMS = [
  { code: 'einzelzimmer', price_per_night: 89, price_single_use: null, price_from: 89 },
  { code: 'doppelzimmer', price_per_night: 119, price_single_use: 99, price_from: 99 },
  { code: 'suite', price_per_night: 179, price_single_use: null, price_from: 179 },
];

const AVAILABILITY = [
  { code: 'einzelzimmer', state: 'unsuitable', nights: null, total_price: null },
  { code: 'doppelzimmer', state: 'available', nights: 2, total_price: 238 },
  { code: 'suite', state: 'booked_out', nights: 2, total_price: 358 },
];

const STAY = `anreise=${isoDate(14)}&abreise=${isoDate(16)}&erwachsene=2&kinder=0&babys=0`;

/** Answers the two API calls of the page, the availability with the given response. */
function stubApi(availability: Response | Error) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.startsWith('/api/public/rooms/')) {
        return Promise.resolve(Response.json(ROOMS));
      }
      return availability instanceof Error
        ? Promise.reject(availability)
        : Promise.resolve(availability);
    }),
  );
}

function renderAt(address: string) {
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/zimmer" element={<RoomsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RoomsPage', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the from prices before a search', async () => {
    stubApi(new Error('not called'));
    renderAt('/zimmer');

    const doubleRoom = screen.getByRole('article', { name: 'Doppelzimmer' });
    expect(await within(doubleRoom).findByText(/ab 99\s€/)).toBeInTheDocument();
    expect(
      within(doubleRoom).getByText(/zur alleinigen Nutzung, zu zweit 119\s€/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /anfragen/ })).not.toBeInTheDocument();
  });

  it('puts the free rooms first and names the reason for the others', async () => {
    stubApi(Response.json(AVAILABILITY));
    renderAt(`/zimmer?${STAY}`);

    expect(await screen.findByText('1 von 3 Zimmerarten ist frei.')).toBeInTheDocument();
    const names = screen
      .getAllByRole('article')
      .map((article) => article.getAttribute('aria-labelledby'));
    expect(names).toEqual(['title-doppelzimmer', 'title-suite', 'title-einzelzimmer']);
    expect(screen.getByRole('button', { name: 'Doppelzimmer anfragen' })).toBeInTheDocument();
    expect(screen.getByText('In diesem Zeitraum leider ausgebucht')).toBeInTheDocument();
    expect(screen.getByText('Nicht für 2 Erwachsene geeignet')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/public/availability/?arrival=${isoDate(14)}&departure=${isoDate(16)}&adults=2&children=0&babies=0&separate_beds=false&accessible=false`,
      expect.anything(),
    );
  });

  it('shows that it is checking while the API answers', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    renderAt(`/zimmer?${STAY}`);

    expect(screen.getByRole('button', { name: 'Wird geprüft …' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('asks to wait after too many searches', async () => {
    stubApi(new Response(null, { status: 429 }));
    renderAt(`/zimmer?${STAY}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(/sehr oft gesucht/);
  });

  it('passes on the message of the API for a stay it does not accept', async () => {
    stubApi(
      Response.json({ arrival: ['Die Anreise liegt in der Vergangenheit.'] }, { status: 400 }),
    );
    renderAt(`/zimmer?${STAY}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Die Anreise liegt in der Vergangenheit.',
    );
  });

  it('says so when the hotel cannot be reached', async () => {
    stubApi(new TypeError('Failed to fetch'));
    renderAt(`/zimmer?${STAY}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Verbindung zum Hotel/);
  });

  it('checks an old link before asking the API', () => {
    stubApi(new Error('not called'));
    renderAt('/zimmer?anreise=2020-01-01&abreise=2020-01-03');

    expect(screen.getByRole('alert')).toHaveTextContent('Die Anreise liegt in der Vergangenheit.');
    expect(fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('availability'),
      expect.anything(),
    );
  });
});
