import { useEffect, useState } from 'react';
import type { Callback, CallbackStatus } from '../types';
import { getCookie } from '../utils/cookies';
import { formatCallbackStatus } from '../utils/format';
import { CallbackCard } from './CallbackCard';

type CallbackListProps = {
  onSessionExpired: () => void;
};

const STATUS_FILTERS: CallbackStatus[] = ['offen', 'erledigt', 'nicht_erreicht'];

/** Lists the callbacks of one status and lets the team switch the status filter. */
export function CallbackList({ onSessionExpired }: CallbackListProps) {
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<CallbackStatus>('offen');

  useEffect(() => {
    let ignore = false;
    async function loadCallbacks() {
      try {
        const response = await fetch(`/api/callbacks/?status=${statusFilter}`);
        if (ignore) {
          return;
        }
        if (response.status === 403) {
          onSessionExpired();
          return;
        }
        if (!response.ok) {
          console.error(`Loading the callbacks failed with status ${response.status}`);
          setError('Die Rückrufe konnten nicht geladen werden.');
          return;
        }
        const data: Callback[] = await response.json();
        if (ignore) {
          return;
        }
        setCallbacks(data);
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }
    loadCallbacks();

    return () => {
      ignore = true;
    };
  }, [statusFilter, onSessionExpired]);

  function selectFilter(status: CallbackStatus) {
    setStatusFilter(status);
    setCallbacks([]);
    setError(null);
    setIsLoading(true);
  }

  async function changeStatus(id: number, status: CallbackStatus) {
    const response = await fetch(`/api/callbacks/${id}/`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCookie('csrftoken') ?? '',
      },
      body: JSON.stringify({ status }),
    });
    if (response.status === 403) {
      onSessionExpired();
      return;
    }
    if (!response.ok) {
      console.error(`Changing the status of callback ${id} failed with status ${response.status}`);
      setError('Der Status konnte nicht geändert werden.');
      return;
    }
    setCallbacks((current) => current.filter((callback) => callback.id !== id));
  }

  return (
    <section>
      <h2>Rückrufe</h2>
      <div role="group" aria-label="Status">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={status === statusFilter}
            onClick={() => selectFilter(status)}
          >
            {formatCallbackStatus(status)}
          </button>
        ))}
      </div>
      {isLoading && <p role="status">Die Rückrufe werden geladen</p>}
      {error && <p role="alert">{error}</p>}
      {!isLoading && !error && callbacks.length === 0 && (
        <p role="status">Es gibt keine Rückrufe</p>
      )}
      {callbacks.map((callback) => (
        <CallbackCard key={callback.id} callback={callback} onStatusChange={changeStatus} />
      ))}
    </section>
  );
}
