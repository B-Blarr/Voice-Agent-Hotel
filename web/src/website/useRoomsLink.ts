import type { MouseEvent } from 'react';
import { useLocation } from 'react-router';
import { focusSearch } from './focusSearch';

/**
 * The click handler for the link to the rooms page in the header. On the rooms
 * page itself the link would lead nowhere or throw away the search result, so
 * it moves to the search bar instead. Everywhere else it works as usual.
 */
export function useRoomsLink() {
  const { pathname } = useLocation();

  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (pathname === '/zimmer') {
      event.preventDefault();
      focusSearch();
    }
  };
}
