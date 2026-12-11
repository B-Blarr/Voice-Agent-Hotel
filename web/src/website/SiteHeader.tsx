import type { MouseEvent } from 'react';
import { Link } from 'react-router';
import { Container } from './Container';
import { LineLink } from './LineLink';
import { useRoomsLink } from './useRoomsLink';

const NAV_LINK_CLASSES =
  'px-2 py-2.5 font-medium text-white after:inset-x-2 after:bottom-1 xs:px-3 xs:after:inset-x-3';

/** Moves to the contact details in the footer, which every page has. */
function showContact(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const footer = document.getElementById('kontakt');
  footer?.scrollIntoView();
  footer?.focus({ preventScroll: true });
}

/**
 * The bar at the top of every page, dark green or see-through over the photo of the home page.
 * Below 400 pixels the links move to a second row.
 */
export function SiteHeader({ overPhoto }: { overPhoto: boolean }) {
  const showRooms = useRoomsLink();

  return (
    <header
      className={`text-white [--focus:var(--color-ochre-100)] ${overPhoto ? 'absolute inset-x-0 top-0 z-10' : 'bg-forest-900'}`}
    >
      <Container className="flex min-h-19 items-center justify-between gap-4 max-[400px]:min-h-0 max-[400px]:flex-wrap max-[400px]:gap-0 max-[400px]:pt-2.5 max-[400px]:pb-1.5">
        <Link
          to="/"
          className="font-serif text-[1.3rem] leading-[normal] font-semibold tracking-[0.01em] xs:text-[1.55rem]"
        >
          Hotel Elmblick
        </Link>
        <nav
          aria-label="Hauptnavigation"
          className="flex items-center gap-1 max-[400px]:-ml-2 max-[400px]:w-full"
        >
          <LineLink to="/zimmer" onClick={showRooms} className={NAV_LINK_CLASSES}>
            Zimmer <span className="max-xs:hidden">und Preise</span>
          </LineLink>
          <LineLink to="/lage" className={NAV_LINK_CLASSES}>
            Lage
          </LineLink>
          <a
            href="#kontakt"
            onClick={showContact}
            className="ml-3 rounded-md bg-ochre-100 px-3 py-2 font-medium text-forest-900 hover:bg-ochre-200 max-[400px]:ml-auto xs:px-4 motion-safe:transition-[color,background-color,border-color] motion-safe:duration-200"
          >
            Kontakt
          </a>
        </nav>
      </Container>
    </header>
  );
}
