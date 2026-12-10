import { formatGuests, formatLongDate } from '../utils/format';

/** Dates and guests of a search, as the search form holds them. */
export type Stay = {
  arrival: string;
  departure: string;
  adults: number;
  children: number;
  babies: number;
  separateBeds: boolean;
  accessible: boolean;
};

const MAX_NIGHTS = 30;
const MAX_DAYS_AHEAD = 365;

/** Today plus the given number of days, as an ISO date like 2027-03-14, in local time. */
export function isoDate(offsetDays: number): string {
  const day = new Date();
  day.setDate(day.getDate() + offsetDays);
  return day.toLocaleDateString('sv-SE');
}

/** The day after an ISO date, as an ISO date. */
export function nextDay(date: string): string {
  const day = new Date(`${date}T12:00:00`);
  day.setDate(day.getDate() + 1);
  return day.toLocaleDateString('sv-SE');
}

/** The number of nights between two ISO dates. */
export function nightsBetween(arrival: string, departure: string): number {
  return Math.round((Date.parse(departure) - Date.parse(arrival)) / 86_400_000);
}

/** The stay the search form shows before anyone has searched: two weeks ahead, two nights, two adults. */
export function defaultStay(): Stay {
  return {
    arrival: isoDate(14),
    departure: isoDate(16),
    adults: 2,
    children: 0,
    babies: 0,
    separateBeds: false,
    accessible: false,
  };
}

/**
 * Checks a stay with the same rules as the API, so most mistakes are found
 * before anything is sent.
 * @returns the message for the guest, or an empty string if the stay is fine
 */
export function checkStay(stay: Stay): string {
  if (!stay.arrival || !stay.departure) {
    return 'Bitte wählen Sie Anreise und Abreise.';
  }
  if (stay.arrival < isoDate(0)) {
    return 'Die Anreise liegt in der Vergangenheit.';
  }
  if (stay.arrival > isoDate(MAX_DAYS_AHEAD)) {
    return 'Anfragen sind bis ein Jahr im Voraus möglich.';
  }
  if (stay.departure <= stay.arrival) {
    return 'Die Abreise muss nach der Anreise liegen.';
  }
  if (nightsBetween(stay.arrival, stay.departure) > MAX_NIGHTS) {
    return 'Online sind höchstens 30 Nächte möglich.';
  }
  return '';
}

/** Writes a stay into the address of the rooms page, for example ?anreise=2027-03-14&abreise=… */
export function stayToParams(stay: Stay): URLSearchParams {
  const params = new URLSearchParams({
    anreise: stay.arrival,
    abreise: stay.departure,
    erwachsene: String(stay.adults),
    kinder: String(stay.children),
    babys: String(stay.babies),
  });
  if (stay.separateBeds) {
    params.set('getrennt', '1');
  }
  if (stay.accessible) {
    params.set('barrierefrei', '1');
  }
  return params;
}

/**
 * Reads a stay back from the address. Counts outside the choices of the form fall back to the defaults.
 * @returns the stay, or null if the address holds no dates
 */
export function stayFromParams(params: URLSearchParams): Stay | null {
  const arrival = params.get('anreise');
  const departure = params.get('abreise');
  if (!arrival || !departure) {
    return null;
  }
  const count = (name: string, min: number, max: number, fallback: number) => {
    const value = Number(params.get(name));
    return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
  };
  return {
    arrival,
    departure,
    adults: count('erwachsene', 1, 4, 2),
    children: count('kinder', 0, 3, 0),
    babies: count('babys', 0, 1, 0),
    separateBeds: params.get('getrennt') === '1',
    accessible: params.get('barrierefrei') === '1',
  };
}

/** Repeats a stay in words, like "24. Dezember 2026 bis 26. Dezember 2026, 2 Erwachsene, barrierefrei". */
export function describeStay(stay: Stay): string {
  const parts = [formatGuests(stay.adults, stay.children, stay.babies)];
  if (stay.separateBeds) {
    parts.push('getrennte Betten');
  }
  if (stay.accessible) {
    parts.push('barrierefrei');
  }
  return `${formatLongDate(stay.arrival)} bis ${formatLongDate(stay.departure)}, ${parts.join(', ')}`;
}

/** Names adults and children for "Nicht für … geeignet", like "1 Erwachsenen und 2 Kinder". */
export function describeGuestsFor(stay: Stay): string {
  const parts = [stay.adults === 1 ? '1 Erwachsenen' : `${stay.adults} Erwachsene`];
  if (stay.children) {
    parts.push(stay.children === 1 ? '1 Kind' : `${stay.children} Kinder`);
  }
  return parts.join(' und ');
}
