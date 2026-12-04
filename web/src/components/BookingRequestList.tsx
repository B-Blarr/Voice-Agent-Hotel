import * as Sentry from '@sentry/react';
import { useEffect, useState } from 'react';
import type { BookingRequest, BookingStatus } from '../types';
import { getCookie } from '../utils/cookies';
import { formatStatus } from '../utils/format';
import { StatusFilter } from './StatusFilter';
import { RequestCard } from './RequestCard';

type BookingRequestListProps = {
  onSessionExpired: () => void;
};

const STATUS_FILTERS: BookingStatus[] = ['offen', 'bestaetigt', 'abgelehnt'];
const STATUS_NOTICES: Record<BookingStatus, string> = {
  offen: 'wieder geöffnet',
  bestaetigt: 'bestätigt',
  abgelehnt: 'abgelehnt',
};

/** Lists the booking requests of one status and lets the team switch the status filter. */
export function BookingRequestList({ onSessionExpired }: BookingRequestListProps) {
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<BookingStatus>('offen');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let ignore = false;
    async function loadRequests() {
      try {
        const response = await fetch(`/api/booking-requests/?status=${statusFilter}`);
        if (ignore) {
          return;
        }
        if (response.status === 403) {
          onSessionExpired();
          return;
        }
        if (!response.ok) {
          console.error(`Loading the booking requests failed with status ${response.status}`);
          setError('Die Buchungsanfragen konnten nicht geladen werden.');
          return;
        }
        const data: BookingRequest[] = await response.json();
        if (ignore) {
          return;
        }
        setRequests(data);
      } catch (reason) {
        if (!ignore) {
          Sentry.captureException(reason);
          setError('Die Buchungsanfragen konnten nicht geladen werden.');
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }
    loadRequests();

    return () => {
      ignore = true;
    };
  }, [statusFilter, onSessionExpired]);

  function selectFilter(status: BookingStatus) {
    setStatusFilter(status);
    setRequests([]);
    setError(null);
    setIsLoading(true);
    setNotice('');
  }

  async function changeStatus(id: number, status: BookingStatus) {
    setPendingId(id);
    setNotice('');
    try {
      const response = await fetch(`/api/booking-requests/${id}/`, {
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
          `Changing the status of booking request ${id} failed with status ${response.status}`,
        );
        setError('Der Status konnte nicht geändert werden.');
        return;
      }
      const name = requests.find((request) => request.id === id)?.name;
      setNotice(`Anfrage von ${name} ${STATUS_NOTICES[status]}.`);
      setRequests((current) => current.filter((request) => request.id !== id));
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
        <h2 className="font-serif text-2xl font-semibold text-forest-900">Buchungsanfragen</h2>
        <StatusFilter
          statuses={STATUS_FILTERS}
          selected={statusFilter}
          formatStatus={formatStatus}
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
          Die Buchungsanfragen werden geladen
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-md bg-red-50 px-4 py-3 text-red-900">
          {error}
        </p>
      )}
      {!isLoading && !error && requests.length === 0 && (
        <p role="status" className="mt-6 text-ink/70">
          Es gibt keine Buchungsanfragen
        </p>
      )}
      {requests.length > 0 && (
        <div className="mt-4 divide-y divide-limestone-300 rounded-lg border border-limestone-300 bg-white">
          {requests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              isPending={pendingId === request.id}
              onStatusChange={changeStatus}
            />
          ))}
        </div>
      )}
    </section>
  );
}
