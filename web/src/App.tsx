import { useCallback, useEffect, useState } from 'react';
import { BookingRequestList } from './components/BookingRequestList';
import { CallbackList } from './components/CallbackList';
import { LoginForm } from './components/LoginForm';
import { getCookie } from './utils/cookies';

export function App() {
  const today = new Date().toLocaleDateString('de-DE');
  const [username, setUsername] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const handleSessionExpired = useCallback(() => {
    setUsername(null);
  }, []);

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

  async function logout() {
    const response = await fetch('/api/auth/logout/', {
      method: 'POST',
      headers: { 'X-CSRFToken': getCookie('csrftoken') ?? '' },
    });
    if (!response.ok) {
      console.error(`Logging out failed with status ${response.status}`);
    }
    setUsername(null);
  }

  return (
    <main>
      <h1>Hotel Elmblick</h1>
      <p>Teambereich</p>
      <p>Heute ist {today}</p>
      {isCheckingSession && <p role="status">Anmeldung wird geprüft</p>}
      {!isCheckingSession && !username && <LoginForm onLogin={setUsername} />}
      {username && (
        <>
          <p>Angemeldet als {username}</p>
          <button type="button" onClick={logout}>
            Abmelden
          </button>
          <BookingRequestList onSessionExpired={handleSessionExpired} />
          <CallbackList onSessionExpired={handleSessionExpired} />
        </>
      )}
    </main>
  );
}
