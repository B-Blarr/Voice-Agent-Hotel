import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { formatEuro } from '../utils/format';
import { fetchAvailability, PublicApiError, type Availability, type RoomCategory } from './api';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { focusSearch } from './focusSearch';
import { PageIntro } from './PageIntro';
import { ROOMS, type RoomContent } from './rooms';
import { SearchForm } from './SearchForm';
import { checkStay, describeGuestsFor, describeStay, stayFromParams, type Stay } from './stay';
import { useRoomCategories } from './useRoomCategories';

const STATE_ORDER = { available: 0, booked_out: 1, unsuitable: 2 };

const AMOUNT_CLASSES =
  'font-serif text-[1.45rem] leading-[normal] font-semibold text-forest-900 lining-nums tabular-nums';
const NOTE_CLASSES =
  'block font-sans text-[0.95rem] leading-[normal] font-normal text-ink/72 normal-nums';

/** The answer of the API to one search, tied to the address it belongs to. */
type Answer = {
  key: string;
  results?: Record<string, Availability>;
  notice?: string;
};

function selectSearch(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  focusSearch();
}

/** The price note before a search, with the price for two where a room can also be used alone. */
function priceNote(category: RoomCategory): string {
  const usedAlone =
    category.price_single_use !== null && category.price_single_use < category.price_per_night;
  const note = usedAlone
    ? `pro Nacht zur alleinigen Nutzung, zu zweit ${formatEuro(category.price_per_night)}`
    : 'pro Nacht';
  return `${note}, Frühstück inklusive`;
}

/** The price line of one room: "from" prices before a search, the total or the reason after it. */
function Offer({
  room,
  category,
  result,
  stay,
}: {
  room: RoomContent;
  category?: RoomCategory;
  result?: Availability;
  stay: Stay | null;
}) {
  const lineClasses =
    'mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-limestone-300 pt-4';

  if (!result || !stay) {
    return (
      <div className={lineClasses}>
        {category && (
          <span className={AMOUNT_CLASSES}>
            ab {formatEuro(category.price_from)}
            <span className={NOTE_CLASSES}>{priceNote(category)}</span>
          </span>
        )}
        <a href="#suche" onClick={selectSearch} className={buttonClasses('dark')}>
          Reisedaten wählen
        </a>
      </div>
    );
  }

  if (result.state === 'available' && result.total_price !== null) {
    const nights = result.nights === 1 ? '1 Nacht' : `${result.nights} Nächte`;
    return (
      <div className={lineClasses}>
        <span className={AMOUNT_CLASSES}>
          {formatEuro(result.total_price)}
          <span className={NOTE_CLASSES}>{nights}, Frühstück inklusive</span>
        </span>
        <button
          type="button"
          aria-label={`${room.name} anfragen`}
          className={buttonClasses('dark')}
        >
          Anfragen
        </button>
      </div>
    );
  }

  const reason =
    result.state === 'booked_out'
      ? 'In diesem Zeitraum leider ausgebucht'
      : `Nicht für ${describeGuestsFor(stay)} geeignet`;
  return (
    <div className={`${lineClasses} min-h-[65px]`}>
      <span className="font-sans text-[1.1rem] leading-[normal] font-medium text-ink/72">
        {reason}
      </span>
    </div>
  );
}

/** One room category with photo, text and its price line. Every second one has the photo on the right. */
function RoomArticle({
  room,
  index,
  category,
  result,
  stay,
}: {
  room: RoomContent;
  index: number;
  category?: RoomCategory;
  result?: Availability;
  stay: Stay | null;
}) {
  const muted = result !== undefined && result.state !== 'available';
  const photoRight = index % 2 === 1;
  return (
    <article
      aria-labelledby={`title-${room.code}`}
      className={`grid gap-5 lg:items-center lg:gap-12 ${photoRight ? 'lg:grid-cols-[1fr_1.1fr]' : 'lg:grid-cols-[1.1fr_1fr]'}`}
    >
      <img
        src={room.image}
        alt={room.alt}
        loading="lazy"
        className={`aspect-[3/2] w-full rounded-md object-cover ${muted ? 'opacity-85' : ''} ${photoRight ? 'lg:order-2' : ''}`}
      />
      <div className="flex flex-col">
        <h2
          id={`title-${room.code}`}
          className="font-serif text-[length:clamp(1.6rem,1.2rem+1.2vw,2rem)] leading-[1.12] font-semibold text-forest-900"
        >
          {room.name}
        </h2>
        <p className="mt-3 max-w-[56ch]">{room.text}</p>
        <ul className="mt-3.5 flex flex-wrap gap-2 text-[0.95rem]">
          {room.tags.map((tag) => (
            <li key={tag} className="rounded bg-forest-700/10 px-2 py-px text-forest-900">
              {tag}
            </li>
          ))}
        </ul>
        <Offer room={room} category={category} result={result} stay={stay} />
      </div>
    </article>
  );
}

/** Answers to the questions that come up most, below the rooms. */
function GoodToKnow() {
  const items = [
    [
      'Kinder',
      'Babys bis 2 Jahre schlafen kostenlos im Babybett. Kinder von 3 bis 6 Jahren übernachten kostenlos im Zustellbett, von 7 bis 12 Jahren kostet es 25 € pro Nacht inklusive Frühstück.',
    ],
    [
      'Barrierefrei',
      'Drei Zimmer im Erdgeschoss haben breitere Türen und eine bodengleiche Dusche. Es gibt einen Aufzug.',
    ],
    ['Check-in und Check-out', 'Check-in von 15 bis 22 Uhr, Check-out bis 11 Uhr.'],
  ];
  return (
    <section
      aria-labelledby="good-to-know-title"
      className="mt-18 grid gap-6 border-t border-limestone-300 pt-14 pb-18 lg:mt-26 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:pt-18 lg:pb-26"
    >
      <h2
        id="good-to-know-title"
        className="font-serif text-[length:clamp(1.9rem,4vw,2.6rem)] leading-[1.12] font-semibold text-forest-900"
      >
        Gut zu wissen
      </h2>
      <dl className="grid gap-4.5">
        {items.map(([term, text]) => (
          <div key={term}>
            <dt className="font-serif text-[1.2rem] leading-[normal] font-semibold text-forest-900">
              {term}
            </dt>
            <dd className="mt-1 max-w-[62ch]">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * The rooms with their prices. With a stay in the address it asks the API
 * which rooms are free, puts those first and names the reason for the others.
 */
export function RoomsPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const stay = useMemo(() => stayFromParams(searchParams), [searchParams]);
  const problem = stay ? checkStay(stay) : '';
  const categories = useRoomCategories();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const resultsTitle = useRef<HTMLHeadingElement>(null);
  const showResults = (location.state as { showResults?: boolean } | null)?.showResults === true;

  useEffect(() => {
    if (!stay || problem) {
      return;
    }
    const controller = new AbortController();
    fetchAvailability(stay, controller.signal)
      .then((rows) =>
        setAnswer({
          key: location.key,
          results: Object.fromEntries(rows.map((row) => [row.code, row])),
        }),
      )
      .catch((error: unknown) => {
        if (error instanceof PublicApiError) {
          setAnswer({ key: location.key, notice: error.message });
        }
      });
    return () => controller.abort();
  }, [stay, problem, location.key]);

  const current = answer?.key === location.key ? answer : null;
  const results = stay && !problem ? (current?.results ?? null) : null;
  const busy = Boolean(stay && !problem && !current);
  const notice = problem || current?.notice || '';

  useEffect(() => {
    if (results && showResults) {
      resultsTitle.current?.scrollIntoView({ block: 'start' });
      resultsTitle.current?.focus({ preventScroll: true });
    }
  }, [results, showResults]);

  const rooms = results
    ? [...ROOMS].sort(
        (a, b) => STATE_ORDER[results[a.code].state] - STATE_ORDER[results[b.code].state],
      )
    : ROOMS;
  const free = results
    ? Object.values(results).filter((row) => row.state === 'available').length
    : 0;
  const freeText =
    free === 0
      ? 'Leider ist keine Zimmerart frei.'
      : free === 1
        ? '1 von 3 Zimmerarten ist frei.'
        : `${free} von 3 Zimmerarten sind frei.`;

  return (
    <>
      <title>Zimmer und Preise | Hotel Elmblick</title>
      <PageIntro title="Zimmer und Preise">
        Wählen Sie Ihre Reisedaten, dann sehen Sie, welche Zimmer frei sind und was Ihr Aufenthalt
        kostet. Frühstück ist immer inklusive.
      </PageIntro>
      <SearchForm key={location.key} initialStay={stay ?? undefined} busy={busy} notice={notice} />
      <Container>
        {results && stay && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pt-12 lining-nums tabular-nums">
            <div>
              <h2
                ref={resultsTitle}
                tabIndex={-1}
                aria-describedby="results-free"
                className="scroll-mt-6 font-serif text-[length:clamp(1.4rem,1.1rem+1vw,1.8rem)] leading-[1.12] font-semibold text-forest-900 lining-nums tabular-nums"
              >
                {describeStay(stay)}
              </h2>
              <p id="results-free" className="mt-1 text-ink/72">
                {freeText}
              </p>
            </div>
            <a href="#suche" onClick={selectSearch} className="text-forest-700 underline">
              Daten ändern
            </a>
          </div>
        )}
        <div className="grid gap-14 pt-12 lg:gap-24 lg:pt-18">
          {rooms.map((room, index) => (
            <RoomArticle
              key={room.code}
              room={room}
              index={index}
              category={categories?.[room.code]}
              result={results?.[room.code]}
              stay={results ? stay : null}
            />
          ))}
        </div>
        <GoodToKnow />
      </Container>
    </>
  );
}
