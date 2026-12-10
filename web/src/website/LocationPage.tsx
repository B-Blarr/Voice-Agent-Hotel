import type { ReactNode } from 'react';
import elmImage from '../assets/elm-reitlingstal.webp';
import fieldPathImage from '../assets/feldweg.webp';
import { Container } from './Container';
import { PageIntro } from './PageIntro';

/** One way of getting here, with a small heading. */
function TravelSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="font-serif text-[length:clamp(1.4rem,1.1rem+1vw,1.8rem)] leading-[1.12] font-semibold text-forest-900"
      >
        {title}
      </h2>
      <p className="mt-2.5 max-w-[60ch]">{children}</p>
    </section>
  );
}

const SURROUNDINGS: [ReactNode, string][] = [
  [
    <>
      Wandern im Naturpark <span className="whitespace-nowrap">Elm-Lappwald</span>
    </>,
    ', zum Beispiel im Reitlingstal',
  ],
  ['Radfahren', ', etwa auf dem Radweg Berlin-Hameln'],
  [
    'Das paläon',
    ' mit den Schöninger Speeren, den ältesten vollständig erhaltenen Jagdwaffen der Welt',
  ],
  ['Schloss Schöningen', ' mit Barockgarten'],
  ['Der Kaiserdom in Königslutter', ', etwa 25 Minuten mit dem Auto'],
  ['Braunschweig und Wolfsburg', ', jeweils 30 bis 45 Minuten mit dem Auto'],
];

/** How to get to the hotel and what there is to see around it. */
export function LocationPage() {
  return (
    <>
      <title>Lage und Anfahrt | Hotel Elmblick</title>
      <PageIntro title="Lage und Anfahrt">
        Das Elmblick liegt am Ortsrand von Schöningen, direkt am Waldrand des Elm. Bis zur nächsten
        Bushaltestelle sind es fünf Minuten zu Fuß.
      </PageIntro>

      <Container>
        <figure className="mt-6">
          <img
            src={elmImage}
            alt="Wiesen, ein Teich und bewaldete Hänge im Reitlingstal"
            width={1280}
            height={720}
            className="max-h-140 w-full rounded-md object-cover"
          />
          <figcaption className="mt-2.5 text-[0.95rem] text-ink/72">
            Das Reitlingstal im Elm, ein beliebter Ausgangspunkt für Wanderungen
          </figcaption>
        </figure>

        <div className="grid gap-8 pt-14 pb-18 lg:grid-cols-3 lg:gap-12 lg:pt-18 lg:pb-26">
          <TravelSection id="by-car" title="Mit dem Auto">
            Aus Richtung Braunschweig oder Hannover über die A2 bis zur Anschlussstelle
            Helmstedt-West, dann auf der B244 nach Schöningen. Aus Richtung Magdeburg oder Berlin
            bis zur Anschlussstelle Marienborn/Helmstedt. Von der Autobahn sind es rund 15 Minuten.
          </TravelSection>
          <TravelSection id="by-train" title="Mit Bahn und Bus">
            Schöningen hat keinen Bahnhof für Reisende. Der nächste ist Helmstedt, dort halten Züge
            aus Braunschweig und Magdeburg. Von dort fährt der Bus 370 etwa stündlich bis Schöningen
            ZOB, mit dem Taxi sind es rund 15 Minuten.
          </TravelSection>
          <TravelSection id="parking" title="Parken und Laden">
            Am Haus gibt es rund 40 kostenlose Stellplätze und vier Ladestationen für Elektroautos.
            Fahrräder schließen Sie vor dem Hotel an, E-Bikes laden kostenlos an unseren Steckdosen.
          </TravelSection>
        </div>
      </Container>

      <section
        aria-labelledby="surroundings-title"
        className="border-t border-limestone-300 py-18 lg:py-26"
      >
        <Container className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2
              id="surroundings-title"
              className="font-serif text-[length:clamp(1.9rem,4vw,2.6rem)] leading-[1.12] font-semibold text-forest-900"
            >
              In der Umgebung
            </h2>
            <ul className="mt-6 border-t border-limestone-300">
              {SURROUNDINGS.map(([place, detail]) => (
                <li key={detail} className="border-b border-limestone-300 py-3.5">
                  <strong className="font-bold text-forest-900">{place}</strong>
                  {detail}
                </li>
              ))}
            </ul>
          </div>
          <img
            src={fieldPathImage}
            alt="Feldweg mit Bäumen, im Hintergrund ein Waldrand"
            width={1200}
            height={800}
            loading="lazy"
            className="aspect-[4/3] w-full rounded-md object-cover"
          />
        </Container>
      </section>
    </>
  );
}
