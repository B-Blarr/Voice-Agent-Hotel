import { BookingRequestList } from './components/BookingRequestList';

export function App() {
  const today = new Date().toLocaleDateString('de-DE');

  return (
    <main>
      <h1>Hotel Elmblick</h1>
      <p>Teambereich</p>
      <p>Heute ist {today}</p>
      <BookingRequestList />
    </main>
  );
}
