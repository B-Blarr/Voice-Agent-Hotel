import { useEffect, useState } from 'react';
import type { BookingRequest, BookingStatus } from '../types';
import { getCookie } from '../utils/cookies';
import { formatStatus } from '../utils/format';
import { RequestCard } from './RequestCard';

type BookingRequestListProps = {
  onSessionExpired: () => void;
};

const STATUS_FILTERS: BookingStatus[] = ['offen', 'bestaetigt', 'abgelehnt'];

/** Lists the booking requests of one status and lets the team switch the status filter. */
export function BookingRequestList({ onSessionExpired }: BookingRequestListProps) {
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<BookingStatus>('offen');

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
  }

  async function changeStatus(id: number, status: BookingStatus) {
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
    setRequests((current) => current.filter((request) => request.id !== id));
  }

  return (
    <section>
      <h2>Buchungsanfragen</h2>
      <div role="group" aria-label="Status">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={status === statusFilter}
            onClick={() => selectFilter(status)}
          >
            {formatStatus(status)}
          </button>
        ))}
      </div>
      {isLoading && <p role="status">Die Buchungsanfragen werden geladen</p>}
      {error && <p role="alert">{error}</p>}
      {!isLoading && !error && requests.length === 0 && (
        <p role="status">Es gibt keine Buchungsanfragen</p>
      )}
      {requests.map((request) => (
        <RequestCard key={request.id} request={request} onStatusChange={changeStatus} />
      ))}
    </section>
  );
}
