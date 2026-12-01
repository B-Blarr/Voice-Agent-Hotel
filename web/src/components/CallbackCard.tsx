import type { Callback, CallbackStatus } from '../types';
import { formatDateTime } from '../utils/format';
import { Button } from './Button';

type CallbackCardProps = {
  callback: Callback;
  isPending: boolean;
  onStatusChange: (id: number, status: CallbackStatus) => void;
};

/** Shows one callback and lets the team mark it as done or not reached while it is open. */
export function CallbackCard({ callback, isPending, onStatusChange }: CallbackCardProps) {
  return (
    <article className="grid gap-4 px-4 py-5 sm:grid-cols-[1fr_auto] sm:px-6">
      <div>
        <h3 className="font-serif text-xl font-semibold text-forest-900">{callback.name}</h3>
        <p className="mt-1">
          <a
            href={`tel:${callback.phone}`}
            className="font-medium tabular-nums text-forest-700 hover:underline"
          >
            {callback.phone}
          </a>
          {callback.reachable && (
            <span className="text-ink/75"> erreichbar {callback.reachable}</span>
          )}
        </p>
        <p className="mt-2">{callback.concern}</p>
        <p className="mt-2 text-sm text-ink/60">
          Eingegangen am {formatDateTime(callback.created_at)}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:items-stretch">
        {callback.status === 'offen' && (
          <>
            <Button
              variant="primary"
              disabled={isPending}
              onClick={() => onStatusChange(callback.id, 'erledigt')}
            >
              Erledigt
            </Button>
            <Button
              disabled={isPending}
              onClick={() => onStatusChange(callback.id, 'nicht_erreicht')}
            >
              Nicht erreicht
            </Button>
          </>
        )}
        {callback.status !== 'offen' && (
          <Button disabled={isPending} onClick={() => onStatusChange(callback.id, 'offen')}>
            Wieder öffnen
          </Button>
        )}
      </div>
    </article>
  );
}
