import { BookingRequestList } from './components/BookingRequestList';
import { CallbackList } from './components/CallbackList';

export function App() {
  const today = new Date().toLocaleDateString('de-DE');

  return (
    <main>
      <h1>Hotel Elmblick</h1>
      <p>Teambereich</p>
      <p>Heute ist {today}</p>
      <BookingRequestList />
      <CallbackList />
    </main>
  );
}
