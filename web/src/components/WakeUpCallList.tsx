import * as Sentry from '@sentry/react';
import { useEffect, useState } from 'react';
import type { WakeUpCall, WakeUpCallStatus } from '../types';
import { getCookie } from '../utils/cookies';
import { formatWakeUpCallStatus } from '../utils/format';
import { StatusFilter } from './StatusFilter';
import { WakeUpCallCard } from './WakeUpCallCard';

type WakeUpCallListProps = {
  onSessionExpired: () => void;
};

const STATUS_FILTERS: WakeUpCallStatus[] = ['offen', 'erledigt', 'storniert'];

const STATUS_NOTICES: Record<WakeUpCallStatus, string> = {
  offen: 'wieder geöffnet',
  erledigt: 'erledigt',
  storniert: 'storniert',
};

const RELOAD_INTERVAL_MS = 60_000;

/** Lists the wake-up calls of one status, the next one first, and reloads them every minute. */
export function WakeUpCallList({ onSessionExpired }: WakeUpCallListProps) {
  const [wakeUpCalls, setWakeUpCalls] = useState<WakeUpCall[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<WakeUpCallStatus>('offen');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), RELOAD_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadWakeUpCalls() {
      try {
        const response = await fetch(`/api/wake-up-calls/?status=${statusFilter}`);
        if (ignore) {
          return;
        }
        if (response.status === 403) {
          onSessionExpired();
          return;
        }
        if (!response.ok) {
          console.error(`Loading the wake-up calls failed with status ${response.status}`);
          setLoadError('Die Weckrufe konnten nicht geladen werden.');
          return;
        }
        const data: WakeUpCall[] = await response.json();
        if (ignore) {
          return;
        }
        setWakeUpCalls(data);
        setLoadError(null);
      } catch (reason) {
        if (!ignore) {
          Sentry.captureException(reason);
          setLoadError('Die Weckrufe konnten nicht geladen werden.');
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }
    loadWakeUpCalls();

    return () => {
      ignore = true;
    };
  }, [statusFilter, now, onSessionExpired]);

  function selectFilter(status: WakeUpCallStatus) {
    setStatusFilter(status);
    setWakeUpCalls([]);
    setLoadError(null);
    setChangeError(null);
    setIsLoading(true);
    setNotice('');
  }

  async function changeStatus(id: number, status: WakeUpCallStatus) {
    setPendingId(id);
    setNotice('');
    setChangeError(null);
    try {
      const response = await fetch(`/api/wake-up-calls/${id}/`, {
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
      if (response.status === 409) {
        setChangeError('Für dieses Zimmer gibt es zu dieser Zeit schon einen neuen Weckruf.');
        return;
      }
      if (!response.ok) {
        console.error(
          `Changing the status of wake-up call ${id} failed with status ${response.status}`,
        );
        setChangeError('Der Status konnte nicht geändert werden.');
        return;
      }
      const room = wakeUpCalls.find((wakeUpCall) => wakeUpCall.id === id)?.room;
      setNotice(`Weckruf für Zimmer ${room} ${STATUS_NOTICES[status]}.`);
      setWakeUpCalls((current) => current.filter((wakeUpCall) => wakeUpCall.id !== id));
    } catch (reason) {
      Sentry.captureException(reason);
      setChangeError('Der Status konnte nicht geändert werden.');
    } finally {
      setPendingId(null);
    }
  }

  const error = changeError ?? loadError;

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl font-semibold text-forest-900">Weckrufe</h2>
        <StatusFilter
          statuses={STATUS_FILTERS}
          selected={statusFilter}
          formatStatus={formatWakeUpCallStatus}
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
          Die Weckrufe werden geladen
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-md bg-red-50 px-4 py-3 text-red-900">
          {error}
        </p>
      )}
      {!isLoading && !error && wakeUpCalls.length === 0 && (
        <p role="status" className="mt-6 text-ink/70">
          Es gibt keine Weckrufe
        </p>
      )}
      {wakeUpCalls.length > 0 && (
        <div className="mt-4 divide-y divide-limestone-300 rounded-lg border border-limestone-300 bg-white">
          {wakeUpCalls.map((wakeUpCall) => (
            <WakeUpCallCard
              key={wakeUpCall.id}
              wakeUpCall={wakeUpCall}
              isOverdue={
                wakeUpCall.status === 'offen' &&
                !wakeUpCall.nina_calls &&
                new Date(wakeUpCall.wake_up_at).getTime() < now
              }
              isPending={pendingId === wakeUpCall.id}
              onStatusChange={changeStatus}
            />
          ))}
        </div>
      )}
    </section>
  );
}
