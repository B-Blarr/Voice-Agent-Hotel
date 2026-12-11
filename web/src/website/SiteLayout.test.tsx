import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { isoDate } from './stay';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('SiteLayout', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('moves the focus to the heading of the new page', async () => {
    renderAt('/lage');
    await userEvent.click(screen.getByRole('link', { name: 'Impressum' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Impressum' })).toHaveFocus();
  });

  it('leaves the focus alone when a page is first opened', () => {
    renderAt('/lage');

    expect(screen.getByRole('heading', { level: 1, name: 'Lage und Anfahrt' })).not.toHaveFocus();
  });

  it('marks the open page in the navigation', () => {
    renderAt('/datenschutz');

    expect(screen.getByRole('link', { name: 'Datenschutz' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Impressum' })).not.toHaveAttribute('aria-current');
  });

  it('moves the focus to the contact details in the footer', async () => {
    renderAt('/lage');
    await userEvent.click(screen.getByRole('link', { name: 'Kontakt' }));

    expect(screen.getByRole('contentinfo')).toHaveFocus();
  });

  it('answers an unknown address in the look of the website', () => {
    renderAt('/gibt-es-nicht');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Seite nicht gefunden' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Zum Teambereich' })).not.toBeInTheDocument();
  });

  it('leads to the search bar from the rooms page and keeps the result', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url.startsWith('/api/public/availability/')
              ? [
                  { code: 'einzelzimmer', state: 'unsuitable', nights: null, total_price: null },
                  { code: 'doppelzimmer', state: 'available', nights: 2, total_price: 238 },
                  { code: 'suite', state: 'booked_out', nights: 2, total_price: null },
                ]
              : [],
          ),
        ),
      ),
    );
    renderAt(`/zimmer?anreise=${isoDate(14)}&abreise=${isoDate(16)}&erwachsene=2`);
    await screen.findByText('1 von 3 Zimmerarten ist frei.');

    await userEvent.click(screen.getByRole('link', { name: 'Zimmer und Preise' }));
    expect(screen.getByLabelText('Anreise')).toHaveFocus();
    expect(screen.getByText('1 von 3 Zimmerarten ist frei.')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('opens the rooms page from any other page', async () => {
    renderAt('/lage');
    await userEvent.click(screen.getByRole('link', { name: 'Zimmer und Preise' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Zimmer und Preise' })).toHaveFocus();
  });

  it('says that the number follows when the build has none', () => {
    vi.stubEnv('VITE_PHONE_NUMBER', '');
    renderAt('/lage');

    expect(screen.getByText('Telefonnummer folgt')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Nina anrufen' })).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('shows the number with a button that calls Nina', () => {
    vi.stubEnv('VITE_PHONE_NUMBER', '05352 123456');
    renderAt('/lage');

    expect(screen.getByText('05352 123456')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nina anrufen' })).toHaveAttribute(
      'href',
      'tel:+495352123456',
    );
    vi.unstubAllEnvs();
  });
});
