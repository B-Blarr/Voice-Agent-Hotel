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
export class PublicApiError extends Error {}

const UNREACHABLE =
  'Die Verbindung zum Hotel hat gerade nicht geklappt. Bitte versuchen Sie es in einem Moment noch einmal.';
const THROTTLED =
  'Sie haben in kurzer Zeit sehr oft gesucht. Bitte warten Sie eine Minute und versuchen Sie es dann noch einmal.';

/** Picks the message for a failed answer: the throttle, the first message of a 400 or a general one. */
export async function messageFor(response: Response): Promise<string> {
  if (response.status === 429) {
    return THROTTLED;
  }
  if (response.status === 400) {
    const body: unknown = await response.json().catch(() => null);
    const first = body && typeof body === 'object' ? Object.values(body).flat()[0] : null;
    if (typeof first === 'string') {
      return first;
    }
  }
  return UNREACHABLE;
}

/**
 * Asks which room categories are free for a stay. Every category comes back
 * with a state, so the page can say why one cannot be requested.
 * @throws PublicApiError with a message for the guest
 */
export async function fetchAvailability(stay: Stay, signal?: AbortSignal): Promise<Availability[]> {
  const params = new URLSearchParams({
    arrival: stay.arrival,
    departure: stay.departure,
    adults: String(stay.adults),
    children: String(stay.children),
    babies: String(stay.babies),
    separate_beds: String(stay.separateBeds),
    accessible: String(stay.accessible),
  });
  let response: Response;
  try {
    response = await fetch(`/api/public/availability/?${params}`, { signal });
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throw new PublicApiError(UNREACHABLE);
  }
  if (!response.ok) {
    throw new PublicApiError(await messageFor(response));
  }
  return response.json();
}
