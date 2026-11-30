import { useState } from 'react';
import type { SubmitEvent } from 'react';
import elmImage from '../assets/elm-reitlingstal.webp';
import { getCookie } from '../utils/cookies';
import { Button } from './Button';

const INPUT_CLASSES =
  'mt-1 block w-full rounded-md border border-limestone-300 px-3 py-2 focus:border-forest-700';

type LoginFormProps = {
  onLogin: (username: string) => void;
};

/** Asks for username and password and logs a team member in. */
export function LoginForm({ onLogin }: LoginFormProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    await fetch('/api/auth/csrf/');
    const response = await fetch('/api/auth/login/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCookie('csrftoken') ?? '',
      },
      body: JSON.stringify({ username, password }),
    });
    if (!response.ok) {
      setError(
        response.status === 429
          ? 'Zu viele Versuche. Bitte warte eine Minute.'
          : 'Benutzername oder Passwort ist falsch.',
      );
      return;
    }
    const data: { username: string } = await response.json();
    onLogin(data.username);
  }

  return (
    <div className="mx-auto mt-6 max-w-xl overflow-hidden rounded-lg border border-limestone-300 bg-white">
      <img src={elmImage} alt="" className="aspect-video w-full" />
      <form onSubmit={handleSubmit} className="p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-semibold text-forest-900">Anmelden</h2>
        <label className="mt-5 block">
          Benutzername
          <input
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            className={INPUT_CLASSES}
          />
        </label>
        <label className="mt-4 block">
          Passwort
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            className={INPUT_CLASSES}
          />
        </label>
        {error && (
          <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="mt-6 w-full py-2">
          Anmelden
        </Button>
      </form>
    </div>
  );
}
