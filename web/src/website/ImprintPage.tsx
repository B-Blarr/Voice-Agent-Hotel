import { LegalPage, LegalSection, TextLink } from './LegalPage';

/** The legal notice of the website, the same details as on benjaminblarr.de. */
export function ImprintPage() {
  return (
    <LegalPage title="Impressum">
      <LegalSection title="Angaben gemäß § 5 DDG">
        <p>
          Benjamin Blarr
          <br />
          Lindenweg 2
          <br />
          38364 Schöningen
        </p>
      </LegalSection>
      <LegalSection title="Kontakt">
        <p>
          E-Mail: <TextLink href="mailto:b.blarr@gmx.de">b.blarr@gmx.de</TextLink>
        </p>
      </LegalSection>
      <LegalSection title="Über Hotel Elmblick">
        <p>
          Hotel Elmblick ist ein fiktives Hotel. Ein Unternehmen dieses Namens gibt es nicht,
          Anfragen über diese Website werden nicht als Buchung bearbeitet.
        </p>
      </LegalSection>
      <LegalSection title="Haftung für Inhalte">
        <p>
          Die Inhalte dieser Website wurden mit Sorgfalt erstellt. Für Richtigkeit, Vollständigkeit
          und Aktualität kann ich jedoch keine Gewähr übernehmen.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
