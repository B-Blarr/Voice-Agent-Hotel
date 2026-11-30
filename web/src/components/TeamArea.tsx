import { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { getCookie } from '../utils/cookies';
import { BookingRequestList } from './BookingRequestList';
import { CallbackList } from './CallbackList';
import { LoginForm } from './LoginForm';

/** The team area behind the login, with one page for the booking requests and one for the callbacks. */
export function TeamArea() {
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
    <>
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
          <nav aria-label="Teambereich">
            <NavLink to="requests">Buchungsanfragen</NavLink>
            <NavLink to="callbacks">Rückrufe</NavLink>
          </nav>
          <Routes>
            <Route index element={<Navigate to="requests" replace />} />
            <Route
              path="requests"
              element={<BookingRequestList onSessionExpired={handleSessionExpired} />}
            />
            <Route
              path="callbacks"
              element={<CallbackList onSessionExpired={handleSessionExpired} />}
            />
          </Routes>
        </>
      )}
    </>
  );
}
