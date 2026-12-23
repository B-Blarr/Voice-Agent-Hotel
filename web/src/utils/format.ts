import type { BookingStatus, CallbackStatus, WakeUpCall, WakeUpCallStatus } from '../types';

/** Turns an ISO date like 2027-11-20 into the German format 20.11.2027. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

/** Turns a timestamp from the API into German date and time, like 28.11.2026, 15:30. */
export function formatDateTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Writes the time of a wake-up call in the hotel's time zone, like Mi., 23.12.2026, 06:30 Uhr. */
export function formatWakeUpTime(timestamp: string): string {
  const text = new Date(timestamp).toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${text} Uhr`;
}

const CATEGORY_LABELS: Record<string, string> = {
  einzelzimmer: 'Einzelzimmer',
  doppelzimmer: 'Doppelzimmer',
  suite: 'Suite',
};

/** Turns a room category code like doppelzimmer into its name, or keeps the code if it is unknown. */
export function formatCategory(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  offen: 'Offen',
  bestaetigt: 'Bestätigt',
  abgelehnt: 'Abgelehnt',
};

export function formatStatus(status: BookingStatus): string {
  return STATUS_LABELS[status];
}

const CALLBACK_STATUS_LABELS: Record<CallbackStatus, string> = {
  offen: 'Offen',
  erledigt: 'Erledigt',
  nicht_erreicht: 'Nicht erreicht',
};

/** Turns a callback status like nicht_erreicht into its label. */
export function formatCallbackStatus(status: CallbackStatus): string {
  return CALLBACK_STATUS_LABELS[status];
}

const WAKE_UP_CALL_STATUS_LABELS: Record<WakeUpCallStatus, string> = {
  offen: 'Offen',
  erledigt: 'Erledigt',
  storniert: 'Storniert',
};

/** Turns a wake-up call status like storniert into its label. */
export function formatWakeUpCallStatus(status: WakeUpCallStatus): string {
  return WAKE_UP_CALL_STATUS_LABELS[status];
}

/** Says who makes an open wake-up call: Nina, the team, or the team after Nina reached nobody. */
export function formatWakeUpCaller({
  nina_calls,
  attempts,
}: Pick<WakeUpCall, 'nina_calls' | 'attempts'>): string {
  if (nina_calls) {
    return attempts === 0 ? 'Nina ruft an' : `Nina ruft an, Versuch ${attempts} von 2`;
  }
  return attempts === 0
    ? 'Das Team weckt'
    : 'Nina hat den Gast nicht erreicht, bitte vom Team wecken';
}

/** Describes who is travelling, like "2 Erwachsene, 1 Kind, 1 Baby". Children and babies only appear if there are any. */
export function formatGuests(adults: number, children: number, babies: number): string {
  const parts: string[] = [];
  parts.push(`${adults} ${adults === 1 ? 'Erwachsener' : 'Erwachsene'}`);
  if (children > 0) {
    parts.push(`${children} ${children === 1 ? 'Kind' : 'Kinder'}`);
  }
  if (babies > 0) {
    parts.push(`${babies} ${babies === 1 ? 'Baby' : 'Babys'}`);
  }
  return parts.join(', ');
}

/** Writes an amount in euros the German way, like 1.238 € or 99,50 €. */
export function formatEuro(amount: number): string {
  return `${amount.toLocaleString('de-DE', { maximumFractionDigits: 2 })}\u00a0€`;
}

/** Writes a stay as a short range of dates, like 24.12. bis 26.12.2026, with both years only across a new year. */
export function formatDateRange(arrival: string, departure: string): string {
  const start = formatDate(arrival);
  const sameYear = arrival.slice(0, 4) === departure.slice(0, 4);
  return `${sameYear ? start.slice(0, 6) : start} bis ${formatDate(departure)}`;
}
