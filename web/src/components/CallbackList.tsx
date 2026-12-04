import * as Sentry from '@sentry/react';
import { useEffect, useState } from 'react';
import type { Callback, CallbackStatus } from '../types';
import { getCookie } from '../utils/cookies';
import { formatCallbackStatus } from '../utils/format';
import { StatusFilter } from './StatusFilter';
import { CallbackCard } from './CallbackCard';

type CallbackListProps = {
  onSessionExpired: () => void;
};

const STATUS_FILTERS: CallbackStatus[] = ['offen', 'erledigt', 'nicht_erreicht'];

const STATUS_NOTICES: Record<CallbackStatus, string> = {
  offen: 'wieder geöffnet',
  erledigt: 'erledigt',
  nicht_erreicht: 'als nicht erreicht markiert',
};

/** Lists the callbacks of one status and lets the team switch the status filter. */
export function CallbackList({ onSessionExpired }: CallbackListProps) {
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<CallbackStatus>('offen');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [notice, setNotice] = useState('');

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
      } catch (reason) {
        if (!ignore) {
          Sentry.captureException(reason);
          setError('Die Rückrufe konnten nicht geladen werden.');
        }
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
    setNotice('');
  }

  async function changeStatus(id: number, status: CallbackStatus) {
    setPendingId(id);
    setNotice('');
    try {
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
        console.error(
          `Changing the status of callback ${id} failed with status ${response.status}`,
        );
        setError('Der Status konnte nicht geändert werden.');
        return;
      }
      const name = callbacks.find((callback) => callback.id === id)?.name;
      setNotice(`Rückruf an ${name} ${STATUS_NOTICES[status]}.`);
      setCallbacks((current) => current.filter((callback) => callback.id !== id));
    } catch (reason) {
      Sentry.captureException(reason);
      setError('Der Status konnte nicht geändert werden.');
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl font-semibold text-forest-900">Rückrufe</h2>
        <StatusFilter
          statuses={STATUS_FILTERS}
          selected={statusFilter}
          formatStatus={formatCallbackStatus}
          onSelect={selectFilter}
        />
      </div>
      <div role="status">
        {notice && (
          <p className="mt-4 rounded-md bg-forest-100 px-4 py-2 text-forest-900">{notice}</p>
        )}
      </div>
      {isLoading && (
        <p role="status" className="mt-6 text-ink/70">
          Die Rückrufe werden geladen
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-md bg-red-50 px-4 py-3 text-red-900">
          {error}
        </p>
      )}
      {!isLoading && !error && callbacks.length === 0 && (
        <p role="status" className="mt-6 text-ink/70">
          Es gibt keine Rückrufe
        </p>
      )}
      {callbacks.length > 0 && (
        <div className="mt-4 divide-y divide-limestone-300 rounded-lg border border-limestone-300 bg-white">
          {callbacks.map((callback) => (
            <CallbackCard
              key={callback.id}
              callback={callback}
              isPending={pendingId === callback.id}
              onStatusChange={changeStatus}
            />
          ))}
        </div>
      )}
    </section>
  );
}
