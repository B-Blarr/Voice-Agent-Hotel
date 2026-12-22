import { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { getCookie } from '../utils/cookies';
import { BookingRequestList } from './BookingRequestList';
import { CallbackList } from './CallbackList';
import { LoginForm } from './LoginForm';
import { WakeUpCallList } from './WakeUpCallList';

const TAB_CLASSES =
  'border-b-2 border-transparent py-3 text-ink/70 hover:text-forest-900 aria-[current=page]:border-forest-700 aria-[current=page]:font-medium aria-[current=page]:text-forest-900';

/** The team area behind the login, with one page each for booking requests, callbacks and wake-up calls. */
export function TeamArea() {
  const today = new Date().toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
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
      <header className="bg-forest-900 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 py-5 sm:px-6">
          <div>
            <h1 className="font-serif text-3xl font-semibold leading-none">Hotel Elmblick</h1>
            <p className="mt-1 text-forest-100">Teambereich</p>
          </div>
          {username && (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-forest-100">Angemeldet als {username}</span>
              <button
                type="button"
                onClick={logout}
                className="rounded-md border border-forest-100/40 px-3 py-1.5 font-medium hover:bg-forest-700"
              >
                Abmelden
              </button>
            </div>
          )}
        </div>
      </header>
      {username && (
        <nav aria-label="Teambereich" className="border-b border-limestone-300 bg-white">
          <div className="mx-auto flex max-w-5xl gap-6 px-4 sm:px-6">
            <NavLink to="/team/requests" className={TAB_CLASSES}>
              Buchungsanfragen
            </NavLink>
            <NavLink to="/team/callbacks" className={TAB_CLASSES}>
              Rückrufe
            </NavLink>
            <NavLink to="/team/wake-up-calls" className={TAB_CLASSES}>
              Weckrufe
            </NavLink>
          </div>
        </nav>
      )}
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {username && <p className="mb-4 text-sm text-ink/70">{today}</p>}
        {isCheckingSession && (
          <p role="status" className="text-ink/70">
            Anmeldung wird geprüft
          </p>
        )}
        {!isCheckingSession && !username && <LoginForm onLogin={setUsername} />}
        {username && (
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
            <Route
              path="wake-up-calls"
              element={<WakeUpCallList onSessionExpired={handleSessionExpired} />}
            />
            <Route
              path="*"
              element={<p className="text-ink/75">Diese Seite gibt es im Teambereich nicht.</p>}
            />
          </Routes>
        )}
      </main>
    </>
  );
}
