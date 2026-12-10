import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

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
});
