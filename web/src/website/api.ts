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
