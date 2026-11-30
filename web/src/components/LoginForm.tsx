import { useState } from 'react';
import type { SubmitEvent } from 'react';
import { getCookie } from '../utils/cookies';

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
    <form onSubmit={handleSubmit}>
      <h2>Anmelden</h2>
      <label>
        Benutzername
        <input
          type="text"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
        />
      </label>
      <label>
        Passwort
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit">Anmelden</button>
    </form>
  );
}
