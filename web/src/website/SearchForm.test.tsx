import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { SearchForm } from './SearchForm';
import { isoDate } from './stay';

function RoomsAddress() {
  const location = useLocation();
  return <p>{`${location.pathname}${location.search}`}</p>;
}

function renderForm() {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<SearchForm />} />
        <Route path="/zimmer" element={<RoomsAddress />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SearchForm', () => {
  it('opens the rooms page with the stay in its address', async () => {
    renderForm();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Kinder 3 bis 12 J.' }),
      '1',
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Barrierefreies Zimmer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Verfügbarkeit prüfen' }));

    expect(
      screen.getByText(
        `/zimmer?anreise=${isoDate(14)}&abreise=${isoDate(16)}&erwachsene=2&kinder=1&babys=0&barrierefrei=1`,
      ),
    ).toBeInTheDocument();
  });

  it('moves the departure behind a later arrival', async () => {
    renderForm();
    const arrival = screen.getByLabelText('Anreise');
    await userEvent.clear(arrival);
    await userEvent.type(arrival, isoDate(20));

    expect(screen.getByLabelText('Abreise')).toHaveValue(isoDate(21));
  });

  it('names the problem instead of searching when the dates do not work', async () => {
    renderForm();
    await userEvent.clear(screen.getByLabelText('Abreise'));
    await userEvent.click(screen.getByRole('button', { name: 'Verfügbarkeit prüfen' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Bitte wählen Sie Anreise und Abreise.');
    expect(screen.getByRole('search')).toBeInTheDocument();
  });
});
