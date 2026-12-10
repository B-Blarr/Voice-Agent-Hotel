import type { Stay } from './stay';

/** A room category with its prices, as GET /api/public/rooms/ returns it. */
export type RoomCategory = {
  code: string;
  name: string;
  beds: number;
  extra_bed: boolean;
  price_per_night: number;
  price_single_use: number | null;
  forest_view_surcharge: number;
  price_from: number;
};

/** Loads all room categories with their prices. Needs no login. */
export async function fetchRooms(signal?: AbortSignal): Promise<RoomCategory[]> {
  const response = await fetch('/api/public/rooms/', { signal });
  if (!response.ok) {
    throw new Error(`Loading the rooms failed with status ${response.status}`);
  }
  return response.json();
}

/** Whether a room category can be requested for a stay, as GET /api/public/availability/ returns it. */
export type Availability = {
  code: string;
  name: string;
  state: 'available' | 'booked_out' | 'unsuitable';
  nights: number | null;
  price_per_night: number | null;
  total_price: number | null;
};

/** A failed call to the public API. The message can be shown to the guest as it is. */
export class PublicApiError extends Error {
  /** The form field the API rejected, if it named one. */
  field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

/** The room was free when the guest searched, but someone else took it before the request arrived. */
export class RoomTakenError extends PublicApiError {}

const UNREACHABLE =
  'Die Verbindung zum Hotel hat gerade nicht geklappt. Bitte versuchen Sie es in einem Moment noch einmal.';
const SEARCH_THROTTLED =
  'Sie haben in kurzer Zeit sehr oft gesucht. Bitte warten Sie eine Minute und versuchen Sie es dann noch einmal.';
const REQUEST_THROTTLED =
  'In der letzten Stunde kamen von Ihrem Anschluss schon mehrere Anfragen. Bitte versuchen Sie es später noch einmal.';

/**
 * Turns a failed answer into an error for the guest: the throttle, the first
 * message of a 400 with the field it belongs to, or a general one.
 */
async function errorFor(response: Response, throttled: string): Promise<PublicApiError> {
  if (response.status === 429) {
    return new PublicApiError(throttled);
  }
  if (response.status === 400) {
    const body: unknown = await response.json().catch(() => null);
    const [field, messages] =
      body && typeof body === 'object' ? (Object.entries(body)[0] ?? []) : [];
    const message: unknown = Array.isArray(messages) ? messages[0] : messages;
    if (typeof message === 'string') {
      return new PublicApiError(message, field === 'non_field_errors' ? undefined : field);
    }
  }
  return new PublicApiError(UNREACHABLE);
}

/** Sends a request and turns a failed connection into an error for the guest. */
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (init.signal?.aborted) {
      throw error;
    }
    throw new PublicApiError(UNREACHABLE);
  }
}

/** The stay in the field names of the API. */
function stayFields(stay: Stay) {
  return {
    arrival: stay.arrival,
    departure: stay.departure,
    adults: stay.adults,
    children: stay.children,
    babies: stay.babies,
    separate_beds: stay.separateBeds,
    accessible: stay.accessible,
  };
}

/**
 * Asks which room categories are free for a stay. Every category comes back
 * with a state, so the page can say why one cannot be requested.
 * @throws PublicApiError with a message for the guest
 */
export async function fetchAvailability(stay: Stay, signal?: AbortSignal): Promise<Availability[]> {
  const params = new URLSearchParams(
    Object.entries(stayFields(stay)).map(([name, value]) => [name, String(value)]),
  );
  const response = await send(`/api/public/availability/?${params}`, { signal });
  if (!response.ok) {
    throw await errorFor(response, SEARCH_THROTTLED);
  }
  return response.json();
}

/** What the guest enters in the request form. homepage is the hidden field only bots fill in. */
export type ContactDetails = {
  name: string;
  phone: string;
  email: string;
  wishes: string;
  homepage: string;
};

/**
 * Sends a request for a room. The API checks again that the room is still free,
 * stores the request for the team and tells them by email.
 * @throws RoomTakenError when the room was taken in the meantime
 * @throws PublicApiError with a message for the guest and, for a 400, the field at fault
 */
export async function sendBookingRequest(
  stay: Stay,
  category: string,
  contact: ContactDetails,
): Promise<void> {
  const response = await send('/api/public/booking-requests/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category, ...stayFields(stay), ...contact }),
  });
  if (response.status === 409) {
    throw new RoomTakenError('Die Zimmerart ist nicht mehr frei.');
  }
  if (!response.ok) {
    throw await errorFor(response, REQUEST_THROTTLED);
  }
}
