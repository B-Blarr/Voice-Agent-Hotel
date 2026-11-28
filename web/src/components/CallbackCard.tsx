import type { Callback, CallbackStatus } from '../types';
import { formatCallbackStatus, formatDateTime } from '../utils/format';

type CallbackCardProps = {
  callback: Callback;
  onStatusChange: (id: number, status: CallbackStatus) => void;
};

/** Shows one callback and lets the team mark it as done or not reached while it is open. */
export function CallbackCard({ callback, onStatusChange }: CallbackCardProps) {
  return (
    <article>
      <h3>{callback.name}</h3>
      <p>Eingang: {formatDateTime(callback.created_at)}</p>
      <p>Telefon: {callback.phone}</p>
      <p>Anliegen: {callback.concern}</p>
      {callback.reachable && <p>Erreichbar: {callback.reachable}</p>}
      <p>Status: {formatCallbackStatus(callback.status)}</p>
      {callback.status === 'offen' && (
        <div>
          <button type="button" onClick={() => onStatusChange(callback.id, 'erledigt')}>
            Erledigt
          </button>
          <button type="button" onClick={() => onStatusChange(callback.id, 'nicht_erreicht')}>
            Nicht erreicht
          </button>
        </div>
      )}
      {callback.status !== 'offen' && (
        <button type="button" onClick={() => onStatusChange(callback.id, 'offen')}>
          Wieder öffnen
        </button>
      )}
    </article>
  );
}
