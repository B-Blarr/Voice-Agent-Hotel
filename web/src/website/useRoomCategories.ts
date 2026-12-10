import { useEffect, useState } from 'react';
import { fetchRooms, type RoomCategory } from './api';

/**
 * The room categories with their prices, from the same database Nina reads.
 * @returns the categories by code, or null while loading or when the API cannot be reached
 */
export function useRoomCategories(): Record<string, RoomCategory> | null {
  const [categories, setCategories] = useState<Record<string, RoomCategory> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchRooms(controller.signal)
      .then((rooms) => setCategories(Object.fromEntries(rooms.map((room) => [room.code, room]))))
      .catch(() => {
        // Without prices the rooms are still shown, only the "from" prices are missing.
      });
    return () => controller.abort();
  }, []);

  return categories;
}
