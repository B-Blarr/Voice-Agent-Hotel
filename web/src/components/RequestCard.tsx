import { useState } from 'react';
import type { BookingRequest, BookingStatus } from '../types';
import { formatCategory, formatDate, formatGuests } from '../utils/format';
import { Button } from './Button';

type RequestCardProps = {
  request: BookingRequest;
  isPending: boolean;
  onStatusChange: (id: number, status: BookingStatus) => void;
};

/** Shows one booking request and lets the team confirm or decline it while it is open. */
export function RequestCard({ request, isPending, onStatusChange }: RequestCardProps) {
  const [showDetails, setShowDetails] = useState(false);
  return (
    <article className="grid gap-4 px-4 py-5 sm:grid-cols-[1fr_auto] sm:px-6">
      <div>
        <h3 className="font-serif text-xl font-semibold text-forest-900">{request.name}</h3>
        <p className="mt-1 font-medium tabular-nums">
          {formatDate(request.arrival)} bis {formatDate(request.departure)}
        </p>
        <p className="text-ink/75">
          {formatCategory(request.category)},{' '}
          {formatGuests(request.adults, request.children, request.babies)}
        </p>
        {(request.accessible || request.separate_beds) && (
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {request.accessible && (
              <li className="rounded bg-ochre-100 px-2 text-ochre">Barrierefrei</li>
            )}
            {request.separate_beds && (
              <li className="rounded bg-ochre-100 px-2 text-ochre">Getrennte Betten</li>
            )}
          </ul>
        )}
        <button
          type="button"
          aria-expanded={showDetails}
          onClick={() => setShowDetails(!showDetails)}
          className="mt-3 text-sm text-forest-700 underline-offset-4 hover:underline"
        >
          {showDetails ? 'Kontakt und Wünsche ausblenden' : 'Kontakt und Wünsche anzeigen'}
        </button>
        {showDetails && (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {request.phone && (
              <>
                <dt className="text-ink/60">Telefon</dt>
                <dd>
                  <a href={`tel:${request.phone}`} className="text-forest-700 hover:underline">
                    {request.phone}
                  </a>
                </dd>
              </>
            )}
            {request.email && (
              <>
                <dt className="text-ink/60">E-Mail</dt>
                <dd>
                  <a
                    href={`mailto:${request.email}`}
                    className="break-all text-forest-700 hover:underline"
                  >
                    {request.email}
                  </a>
                </dd>
              </>
            )}
            {request.wishes && (
              <>
                <dt className="text-ink/60">Wünsche</dt>
                <dd>{request.wishes}</dd>
              </>
            )}
          </dl>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:items-stretch">
        {request.status === 'offen' && (
          <>
            <Button
              variant="primary"
              disabled={isPending}
              onClick={() => onStatusChange(request.id, 'bestaetigt')}
            >
              Bestätigen
            </Button>
            <Button disabled={isPending} onClick={() => onStatusChange(request.id, 'abgelehnt')}>
              Ablehnen
            </Button>
          </>
        )}
        {request.status !== 'offen' && (
          <Button disabled={isPending} onClick={() => onStatusChange(request.id, 'offen')}>
            Wieder öffnen
          </Button>
        )}
      </div>
    </article>
  );
}
