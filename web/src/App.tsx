import { useEffect, useState } from 'react';
import { BookingRequestList } from './components/BookingRequestList';
import { CallbackList } from './components/CallbackList';
import { LoginForm } from './components/LoginForm';

export function App() {
  const today = new Date().toLocaleDateString('de-DE');
  const [username, setUsername] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me/');
        if (response.ok) {
          const data: { username: string } = await response.json();
          setUsername(data.username);
        }
      } finally {
        setIsCheckingSession(false);
      }
    }
    checkSession();
  }, []);

  return (
    <main>
      <h1>Hotel Elmblick</h1>
      <p>Teambereich</p>
      <p>Heute ist {today}</p>
      {isCheckingSession && <p role="status">Anmeldung wird geprüft</p>}
      {!isCheckingSession && !username && <LoginForm onLogin={setUsername} />}
      {username && (
        <>
          <BookingRequestList />
          <CallbackList />
        </>
      )}
    </main>
  );
}
