import { Link } from 'react-router';
import fieldPathImage from '../assets/feldweg.webp';
import hotelImage from '../assets/hotel.webp';
import meetingRoomImage from '../assets/tagungsraum.webp';
import forestImage from '../assets/wald.webp';
import { formatEuro } from '../utils/format';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { phoneHref, phoneNumber } from './phone';
import { ROOMS } from './rooms';
import { SearchForm } from './SearchForm';
import { SectionTitle } from './SectionTitle';
import { useRoomCategories } from './useRoomCategories';

const FACTS = [
  [
    'Frühstück inklusive',
    'Ein reichhaltiges Buffet, montags bis freitags von 6:30 bis 10 Uhr, am Wochenende von 7 bis 11 Uhr.',
  ],
  ['Waldblick', 'Etwa die Hälfte der Zimmer und beide Suiten schauen auf den Elm.'],
  ['Parken am Haus', 'Kostenlos, mit vier Ladestationen für E-Autos.'],
  ['Hunde willkommen', 'Für 19 € pro Nacht.'],
  [
    'Restaurant am Abend',
    'Mittwoch bis Sonntag von 17 bis 22 Uhr, auch für Gäste von außerhalb. Tische reservieren Sie telefonisch.',
  ],
];

/** The photo of the beech forest with the main heading, under the see-through header. */
function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative flex min-h-[min(88vh,760px)] items-end bg-forest-900 text-white [--focus:var(--color-ochre-100)] lg:min-h-[clamp(460px,calc(100svh-170px),760px)]"
    >
      <img
        src={forestImage}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 size-full object-cover object-[center_40%]"
      />
      <div className="absolute inset-0 hero-shade" />
      <Container className="relative pt-26 pb-10">
        <h1
          id="hero-title"
          tabIndex={-1}
          className="max-w-[13ch] font-serif text-[length:clamp(2.6rem,7vw,5rem)] leading-[1.12] font-bold text-white text-shadow-[0_1px_12px_rgb(15_26_22/0.35)]"
        >
          Am Waldrand, mit Blick auf den Elm
        </h1>
        <p className="mt-4.5 max-w-[46ch] text-[1.25rem] text-pretty text-white/90">
          Ein familiengeführtes Hotel am Ortsrand von Schöningen. 25&nbsp;Zimmer, Frühstück
          inklusive und der Buchenwald direkt vor der Tür.
        </p>
      </Container>
    </section>
  );
}

/**
 * The welcome text with a picture of the house and the most asked facts about it.
 * The picture is generated, which the footer says on every page.
 */
function Welcome() {
  return (
    <section className="py-18 lg:py-26">
      <Container className="grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div>
          <SectionTitle>Willkommen im Elmblick</SectionTitle>
          <p className="mt-5 max-w-[58ch]">
            Bei uns beginnt der Tag mit Frühstück und endet oft mit einem Spaziergang in den Wald.
            Das Elmblick liegt im Naturpark <span className="whitespace-nowrap">Elm-Lappwald</span>,
            ruhig und trotzdem schnell erreichbar: Von der A2 sind es 15 bis 20 Minuten.
          </p>
          <p className="mt-5 max-w-[58ch]">
            Geschäftsreisende schätzen den ruhigen Schlaf, Familien den Platz und Wanderer die Wege,
            die gleich hinter dem Haus anfangen.
          </p>
        </div>
        <img
          src={hotelImage}
          alt="Das Hotel: ein Fachwerkhaus mit Erdgeschoss aus hellem Stein am Rand eines Buchenwalds, davor eine Terrasse und der Parkplatz mit zwei Ladesäulen"
          width={1536}
          height={864}
        />
      </Container>
      <Container>
        <ul className="mt-10 border-t border-limestone-300">
          {FACTS.map(([title, text]) => (
            <li
              key={title}
              className="grid gap-0.5 border-b border-limestone-300 py-4 md:grid-cols-[14rem_1fr] md:items-baseline md:gap-6"
            >
              <strong className="font-serif text-[1.2rem] leading-[normal] font-semibold text-forest-900">
                {title}
              </strong>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

/** The three room categories as photos, each leading to the rooms page. Prices come from the API. */
function RoomsTeaser() {
  const categories = useRoomCategories();
  return (
    <section aria-labelledby="rooms-title" className="pb-18 lg:pb-26">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <SectionTitle id="rooms-title">Unsere Zimmer</SectionTitle>
          <Link to="/zimmer" className="text-forest-700 underline">
            Alle Zimmer und Preise
          </Link>
        </div>
        <div className="mt-9 grid gap-6 md:grid-cols-3">
          {ROOMS.map((room) => (
            <Link key={room.code} to="/zimmer" className="group">
              <div className="overflow-hidden rounded-md">
                <img
                  src={room.image}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover group-hover:scale-[1.04] motion-safe:transition-transform motion-safe:duration-400"
                />
              </div>
              <h3 className="relative mt-3.5 inline-block pb-1 font-serif text-[1.4rem] leading-[1.12] font-semibold text-forest-900 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-forest-700 after:opacity-0 group-hover:after:opacity-100 motion-safe:after:transition-opacity motion-safe:after:duration-200">
                {room.name}
              </h3>
              <span className="block min-h-[1.55em] font-medium text-forest-700 lining-nums tabular-nums">
                {categories?.[room.code] &&
                  `ab ${formatEuro(categories[room.code].price_from)} pro Nacht`}
              </span>
            </Link>
          ))}
        </div>
      </Container>
    </section>
  );
}

const MEETING_ROOMS = [
  ['Besprechungsraum Birke', 'bis 5 Personen'],
  ['Seminarräume Buche und Eiche', 'je bis 20 Personen'],
  ['Buche und Eiche verbunden', 'bis 50 Personen'],
];

/**
 * The meeting rooms with their sizes. The meeting team arranges everything in person,
 * so the section ends with Nina's number instead of a form. The picture is generated,
 * which the footer says on every page.
 */
function Meetings() {
  const phone = phoneNumber();
  return (
    <section aria-labelledby="meetings-title" className="pb-18 lg:pb-26">
      <Container className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div>
          <SectionTitle id="meetings-title">Tagen am Waldrand</SectionTitle>
          <p className="mt-5 max-w-[58ch]">
            Für Workshops, Klausurtage und Familienfeiern stehen Ihnen drei Tagungsräume zur
            Verfügung. In den Pausen sind Sie in wenigen Schritten im wunderschönen Buchenwald.
          </p>
          <dl className="mt-6 max-w-[58ch] border-t border-limestone-300">
            {MEETING_ROOMS.map(([room, size]) => (
              <div
                key={room}
                className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-limestone-300 py-3"
              >
                <dt>{room}</dt>
                <dd className="ml-auto font-medium text-forest-700 lining-nums tabular-nums">
                  {size}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 max-w-[58ch]">
            Ablauf, Verpflegung und Zimmer für Ihre Gruppe bespricht unser Tagungsteam gern
            persönlich. Rufen Sie einfach an: Nina nimmt Ihre Anfrage rund um die Uhr auf, und wir
            rufen Sie zurück.
          </p>
          {phone && (
            <a href={phoneHref(phone)} className={`mt-6 ${buttonClasses('dark')}`}>
              Nina anrufen
            </a>
          )}
        </div>
        <img
          src={meetingRoomImage}
          alt="Ein Tagungsraum mit langem Holztisch für zwanzig Personen, Flipchart und großen Fenstern zum herbstlichen Buchenwald"
          width={1400}
          height={933}
          loading="lazy"
          className="lg:order-first"
        />
      </Container>
    </section>
  );
}

/** A strip with the field path photo that leads to the page about location and travel. */
function LocationStrip() {
  return (
    <section
      aria-labelledby="location-title"
      className="relative bg-forest-900 text-white [--focus:var(--color-ochre-100)]"
    >
      <img
        src={fieldPathImage}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover object-[center_60%]"
      />
      <div className="absolute inset-0 location-shade" />
      <Container className="relative py-24">
        <SectionTitle id="location-title" onDark className="max-w-[16ch]">
          Ruhig gelegen, schnell erreicht
        </SectionTitle>
        <p className="mt-4 mb-6 max-w-[46ch] text-pretty text-white/90">
          Von der A2 sind es 15 bis 20 Minuten, der Parkplatz am Haus ist kostenlos. Mit der Bahn
          kommen Sie bis Helmstedt, von dort fährt der Bus bis Schöningen.
        </p>
        <Link to="/lage" className={buttonClasses('light')}>
          Lage und Anfahrt
        </Link>
      </Container>
    </section>
  );
}

/** The home page of the hotel. */
export function HomePage() {
  return (
    <>
      <title>Hotel Elmblick</title>
      <Hero />
      <SearchForm />
      <Welcome />
      <RoomsTeaser />
      <Meetings />
      <LocationStrip />
    </>
  );
}
