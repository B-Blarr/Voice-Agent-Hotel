import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomsPage } from './RoomsPage';
import { formatDateRange } from '../utils/format';
import { isoDate } from './stay';

const AVAILABILITY = [
  { code: 'einzelzimmer', state: 'unsuitable', nights: null, total_price: null },
  { code: 'doppelzimmer', state: 'available', nights: 2, total_price: 238 },
  { code: 'suite', state: 'available', nights: 2, total_price: 358 },
];

const STAY = `anreise=${isoDate(14)}&abreise=${isoDate(16)}&erwachsene=2&kinder=0&babys=0`;

/** Answers rooms and availability, and the request with the given response. */
function stubApi(request: Response | Error) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url) => {
    if (url.startsWith('/api/public/rooms/')) {
      return Promise.resolve(Response.json([]));
    }
    if (url.startsWith('/api/public/availability/')) {
      return Promise.resolve(Response.json(AVAILABILITY));
    }
    return request instanceof Error ? Promise.reject(request) : Promise.resolve(request);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Opens the rooms page with a stay and the request form of the double room. */
async function openForm() {
  render(
    <MemoryRouter initialEntries={[`/zimmer?${STAY}`]}>
      <Routes>
        <Route path="/zimmer" element={<RoomsPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Doppelzimmer anfragen' }));
}

/** The message line of the request form, apart from the one in the search bar. */
const requestError = () =>
  screen.getAllByRole('alert').find((element) => element.id === 'request-error');

const send = () => userEvent.click(screen.getByRole('button', { name: 'Anfrage senden' }));

describe('request form', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens below the room with the stay and the price', async () => {
    stubApi(new Error('not sent'));
    await openForm();

    const heading = screen.getByRole('heading', { name: 'Ihre Anfrage für das Doppelzimmer' });
    expect(heading).toHaveFocus();
    expect(screen.getByText(/2 Erwachsene, 238\s€ inklusive Frühstück/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Doppelzimmer anfragen' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('marks phone and email when neither is given', async () => {
    const fetchMock = stubApi(new Error('not sent'));
    await openForm();
    await userEvent.type(screen.getByLabelText('Name'), 'Erika Muster');
    await send();

    expect(requestError()).toHaveTextContent(
      'Bitte geben Sie eine Telefonnummer oder eine E-Mail-Adresse an.',
    );
    expect(screen.getByLabelText('Telefon')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('E-Mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Telefon')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/public/booking-requests/', expect.anything());
  });

  it('sends the request and confirms it', async () => {
    const fetchMock = stubApi(new Response(null, { status: 201 }));
    await openForm();
    await userEvent.type(screen.getByLabelText('Name'), '  Erika Muster ');
    await userEvent.type(screen.getByLabelText('E-Mail'), 'erika@example.com');
    await send();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Danke, Ihre Anfrage ist angekommen',
    );
    expect(screen.getByText('Angefragt')).toBeInTheDocument();
    expect(screen.getByText(formatDateRange(isoDate(14), isoDate(16)))).toBeInTheDocument();
    expect(within(screen.getByRole('status')).getByText(/^238\s€$/)).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls.find(([url]) => url === '/api/public/booking-requests/')!;
    expect(JSON.parse(init?.body as string)).toEqual({
      category: 'doppelzimmer',
      arrival: isoDate(14),
      departure: isoDate(16),
      adults: 2,
      children: 0,
      babies: 0,
      separate_beds: false,
      accessible: false,
      name: 'Erika Muster',
      phone: '',
      email: 'erika@example.com',
      wishes: '',
      homepage: '',
    });
  });

  it('marks the field the API rejected', async () => {
    stubApi(
      Response.json({ email: ['Geben Sie eine gültige E-Mail-Adresse an.'] }, { status: 400 }),
    );
    await openForm();
    await userEvent.type(screen.getByLabelText('Name'), 'Erika Muster');
    await userEvent.type(screen.getByLabelText('E-Mail'), 'erika@example.com');
    await send();

    expect(await screen.findByText('Geben Sie eine gültige E-Mail-Adresse an.')).toHaveAttribute(
      'id',
      'request-error',
    );
    expect(screen.getByLabelText('E-Mail')).toHaveAttribute('aria-invalid', 'true');
  });

  it('closes the form and says so when the room was taken in the meantime', async () => {
    stubApi(Response.json({ detail: 'nicht mehr frei' }, { status: 409 }));
    await openForm();
    await userEvent.type(screen.getByLabelText('Name'), 'Erika Muster');
    await userEvent.type(screen.getByLabelText('Telefon'), '05352 1234');
    await send();

    const notice = await screen.findByText(
      /Das Doppelzimmer ist im gewählten Zeitraum leider nicht mehr frei/,
    );
    expect(notice).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Anfrage senden' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suite anfragen' })).toBeInTheDocument();
    expect(screen.getAllByText('In diesem Zeitraum leider ausgebucht')).toHaveLength(1);
  });

  it('keeps the form when the hotel cannot be reached', async () => {
    stubApi(new TypeError('Failed to fetch'));
    await openForm();
    await userEvent.type(screen.getByLabelText('Name'), 'Erika Muster');
    await userEvent.type(screen.getByLabelText('Telefon'), '05352 1234');
    await send();

    expect(await screen.findByText(/Verbindung zum Hotel/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Erika Muster');
  });
});
