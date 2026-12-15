import { Link } from 'react-router';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { LineLink } from './LineLink';
import { phoneHref, phoneNumber } from './phone';

/**
 * The contact details at the end of every page: where the hotel is and how to
 * reach Nina. The header's "Kontakt" link moves the focus here. Without a
 * phone number in the build, it says that the number follows.
 */
export function SiteFooter() {
  const phone = phoneNumber();

  return (
    <footer
      id="kontakt"
      tabIndex={-1}
      className="bg-forest-900 pt-18 pb-8 text-white/85 [--focus:var(--color-ochre-100)]"
    >
      <Container>
        <h2 className="sr-only">Kontakt</h2>
        <div className="grid gap-10 md:grid-cols-2 xl:gap-12">
          <div>
            <Link
              to="/"
              className="mb-1.5 inline-block font-serif text-[1.3rem] leading-[1.12] font-semibold tracking-[0.01em] text-white xs:text-[1.55rem]"
            >
              Hotel Elmblick
            </Link>
            <p className="mt-2 max-w-[52ch]">
              Am Ortsrand von Schöningen, im Naturpark{' '}
              <span className="whitespace-nowrap">Elm-Lappwald</span>
            </p>
            <p className="mt-2 max-w-[52ch]">Rezeption täglich von 6 bis 22 Uhr</p>
          </div>
          <div>
            <h3 className="font-serif text-[1.3rem] leading-[1.12] font-semibold text-white">
              Anrufen, rund um die Uhr
            </h3>
            <p className="mt-2 max-w-[52ch]">
              Am Telefon begrüßt Sie Nina. Sie beantwortet Fragen zum Haus, prüft freie Zimmer und
              nimmt Ihre Anfrage oder einen Rückrufwunsch auf.
            </p>
            {phone ? (
              <>
                <p className="mt-2 font-serif text-2xl leading-[normal] font-semibold text-ochre-100 lining-nums tabular-nums">
                  {phone}
                </p>
                <a href={phoneHref(phone)} className={`mt-4 ${buttonClasses('light')}`}>
                  Nina anrufen
                </a>
              </>
            ) : (
              <p className="mt-2 font-serif text-2xl leading-[normal] font-semibold text-ochre-100">
                Telefonnummer folgt
              </p>
            )}
            <p className="mt-2 text-[0.9rem] text-white/70">
              Nina ist eine KI-Rezeptionistin. Das Gespräch wird aufgezeichnet.
            </p>
          </div>
        </div>
        <div className="mt-14 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-t border-white/18 pt-5 text-[0.95rem] text-white/70">
          <p className="text-balance md:flex-1">
            Hotel Elmblick ist ein fiktives Hotel. Anfragen werden nicht als Buchung bearbeitet. Die
            Bilder von Haus und Tagungsraum sind KI-generiert.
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
