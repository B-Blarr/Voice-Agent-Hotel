import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { LineLink } from './LineLink';

/** One column of the footer with its heading. */
function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-serif text-[1.3rem] leading-[1.12] font-semibold text-white">{title}</h3>
      {children}
    </div>
  );
}

/**
 * The contact details at the end of every page. The header's "Kontakt" link
 * moves the focus here. The phone number follows with Nina's call button.
 */
export function SiteFooter() {
  return (
    <footer
      id="kontakt"
      tabIndex={-1}
      className="bg-forest-900 pt-18 pb-8 text-white/85 [--focus:var(--color-ochre-100)]"
    >
      <Container>
        <h2 className="sr-only">Kontakt</h2>
        <div className="grid gap-10 md:grid-cols-2 xl:grid-cols-[1.1fr_1.3fr_1fr_1fr] xl:gap-12">
          <div>
            <Link
              to="/"
              className="mb-1.5 inline-block font-serif text-[1.3rem] leading-[1.12] font-semibold tracking-[0.01em] text-white xs:text-[1.55rem]"
            >
              Hotel Elmblick
            </Link>
            <p className="mt-2 max-w-[40ch]">
              Am Ortsrand von Schöningen, im Naturpark{' '}
              <span className="whitespace-nowrap">Elm-Lappwald</span>
            </p>
          </div>
          <FooterColumn title="Anrufen, rund um die Uhr">
            <p className="mt-2 max-w-[40ch]">
              Am Telefon begrüßt Sie Nina. Sie beantwortet Fragen zum Haus, prüft freie Zimmer und
              nimmt Ihre Anfrage oder einen Rückrufwunsch auf.
            </p>
            <p className="mt-2 font-serif text-2xl leading-[normal] font-semibold text-ochre-100">
              Telefonnummer folgt
            </p>
            <p className="mt-2 max-w-[40ch] text-[0.9rem] text-white/70">
              Nina ist eine KI-Rezeptionistin. Das Gespräch wird aufgezeichnet.
            </p>
          </FooterColumn>
          <FooterColumn title="Online anfragen">
            <p className="mt-2 max-w-[40ch]">
              Freie Zimmer und Preise für Ihre Reisedaten sehen und direkt anfragen.
            </p>
            <Link to="/zimmer" className={`mt-4 ${buttonClasses('light')}`}>
              Freie Zimmer prüfen
            </Link>
          </FooterColumn>
          <FooterColumn title="Rezeption im Haus">
            <p className="mt-2 max-w-[40ch]">Täglich von 6 bis 22 Uhr für Sie da.</p>
            <p className="mt-2 max-w-[40ch]">Check-in von 15 bis 22 Uhr, Check-out bis 11 Uhr.</p>
          </FooterColumn>
        </div>
        <div className="mt-14 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-t border-white/18 pt-5 text-[0.95rem] text-white/70">
          <p>
            Hotel Elmblick ist ein fiktives Hotel. Anfragen werden nicht als Buchung bearbeitet.
          </p>
          <nav aria-label="Rechtliches" className="flex gap-6">
            <LineLink to="/impressum" className="text-white after:inset-x-0 after:-bottom-0.5">
              Impressum
            </LineLink>
            <LineLink to="/datenschutz" className="text-white after:inset-x-0 after:-bottom-0.5">
              Datenschutz
            </LineLink>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
