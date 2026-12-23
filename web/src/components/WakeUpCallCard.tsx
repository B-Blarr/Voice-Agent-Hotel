import type { WakeUpCall, WakeUpCallStatus } from '../types';
import { formatDateTime, formatWakeUpCaller, formatWakeUpTime } from '../utils/format';
import { Button } from './Button';

type WakeUpCallCardProps = {
  wakeUpCall: WakeUpCall;
  isOverdue: boolean;
  isPending: boolean;
  onStatusChange: (id: number, status: WakeUpCallStatus) => void;
};

/** Shows one wake-up call and lets the team mark it as done or cancelled while it is open. */
export function WakeUpCallCard({
  wakeUpCall,
  isOverdue,
  isPending,
  onStatusChange,
}: WakeUpCallCardProps) {
  return (
    <article className="grid gap-4 px-4 py-5 sm:grid-cols-[1fr_auto] sm:px-6">
      <div>
        <h3 className="font-serif text-xl font-semibold tabular-nums text-forest-900">
          {formatWakeUpTime(wakeUpCall.wake_up_at)}
        </h3>
        {isOverdue && (
          <p className="mt-1 inline-block rounded bg-red-50 px-2 py-0.5 text-sm font-medium text-red-900">
            Überfällig
          </p>
        )}
        <p className="mt-1">
          <span className="font-medium">Zimmer {wakeUpCall.room}</span>, {wakeUpCall.last_name}
        </p>
        {wakeUpCall.status === 'offen' && <p className="mt-1">{formatWakeUpCaller(wakeUpCall)}</p>}
        {!wakeUpCall.room_occupied && (
          <p className="mt-1 text-sm text-ink/75">
            Zimmer laut Belegung nicht belegt, bitte prüfen
          </p>
        )}
        <p className="mt-2 text-sm text-ink/60">
          Eingegangen am {formatDateTime(wakeUpCall.created_at)}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:items-stretch">
        {wakeUpCall.status === 'offen' ? (
          <>
            <Button
              variant="primary"
              disabled={isPending}
              onClick={() => onStatusChange(wakeUpCall.id, 'erledigt')}
            >
              Erledigt
            </Button>
            <Button disabled={isPending} onClick={() => onStatusChange(wakeUpCall.id, 'storniert')}>
              Stornieren
            </Button>
          </>
        ) : (
          <Button disabled={isPending} onClick={() => onStatusChange(wakeUpCall.id, 'offen')}>
            Wieder öffnen
          </Button>
        )}
      </div>
    </article>
  );
}
