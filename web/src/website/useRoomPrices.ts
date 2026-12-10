import { useEffect, useState } from 'react';
import { fetchRooms } from './api';

/**
 * The lowest price per night of every room category, from the same database Nina reads.
 * @returns the prices by category code, or null while loading or when the API cannot be reached
 */
export function useRoomPrices(): Record<string, number> | null {
  const [prices, setPrices] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchRooms(controller.signal)
      .then((rooms) =>
        setPrices(Object.fromEntries(rooms.map((room) => [room.code, room.price_from]))),
      )
      .catch(() => {
        // Without prices the room teaser still works. The rooms page reports the error.
      });
    return () => controller.abort();
  }, []);

  return prices;
}
