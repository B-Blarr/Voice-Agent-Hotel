import { LegalPage, LegalSection, TextLink } from './LegalPage';

/** The privacy policy of the website, of the request form and of Nina's calls. */
export function PrivacyPage() {
  return (
    <LegalPage title="Datenschutz">
      <p className="mt-3 max-w-[65ch]">
        Hier steht, welche Daten beim Besuch dieser Website, bei einer Anfrage und bei einem Anruf
        bei Nina verarbeitet werden. Hotel Elmblick ist ein fiktives Hotel, die Verarbeitung Ihrer
        Daten ist aber echt.
      </p>

      <LegalSection title="Verantwortlich">
        <p>
          Benjamin Blarr
          <br />
          Lindenweg 2
          <br />
          38364 Schöningen
          <br />
          E-Mail: <TextLink href="mailto:b.blarr@gmx.de">b.blarr@gmx.de</TextLink>
        </p>
      </LegalSection>

      <LegalSection title="Beim Besuch der Website">
        <p>
          Die Website läuft auf einem Server, den ich bei Hostinger miete. Bei jedem Aufruf schreibt
          der Server ein Zugriffsprotokoll mit Ihrer IP-Adresse, Datum und Uhrzeit, der aufgerufenen
          Adresse, der Kennung Ihres Browsers und der Seite, von der Sie gekommen sind. Damit
          erkenne ich Fehler und Angriffe. Die Protokolle werden nach 14 Tagen gelöscht.
        </p>
        <p>
          Damit niemand die Suche oder das Formular massenhaft aufruft, zählt der Server, wie oft
          das von einer IP-Adresse aus geschieht. Dafür merkt er sich die Adresse höchstens eine
          Stunde.
        </p>
        <p>
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, mein berechtigtes Interesse an einer
          sicheren und funktionierenden Website.
        </p>
      </LegalSection>

      <LegalSection title="Cookies und Tracking">
        <p>
          Die Website setzt keine Cookies und nutzt keine Analyse- oder Werbedienste. Schriften und
          Bilder kommen vom eigenen Server, beim Aufruf wird nichts an Google oder andere Anbieter
          übertragen. Nur der interne Bereich für das Hotelteam setzt beim Anmelden technisch
          notwendige Cookies.
        </p>
      </LegalSection>

      <LegalSection title="Anfragen über das Formular">
        <p>
          Wenn Sie ein Zimmer anfragen, speichere ich Ihre Angaben aus dem Formular: Reisedaten,
          Zimmer, Personen, Wünsche, Ihren Namen und Ihre Telefonnummer oder E-Mail-Adresse. Die
          Anfrage liegt in einer Datenbank auf dem Server und wird nach 30 Tagen automatisch
          gelöscht.
        </p>
        <p>
          Über jede neue Anfrage informiert mich eine E-Mail mit denselben Angaben. Sie wird über
          Gmail verschickt, einen Dienst von Google. Diese E-Mails lösche ich nach 30 Tagen.
        </p>
        <p>
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, mein berechtigtes Interesse, Ihre Anfrage
          entgegenzunehmen.
        </p>
      </LegalSection>

      <LegalSection title="Anrufe bei Nina">
        <p>
          Unter der Telefonnummer des Hotels antwortet Nina, eine KI-Rezeptionistin. Telnyx stellt
          die Telefonverbindung her und verarbeitet dabei Ihre Rufnummer. ElevenLabs wandelt Ihre
          Sprache in Text um, erzeugt Ninas Antworten mit einem Sprachmodell von Anthropic und
          spricht sie aus. Nina sagt zu Beginn, dass das Gespräch aufgezeichnet wird.
        </p>
        <p>
          ElevenLabs speichert keine Tonaufnahme. Die Abschrift des Gesprächs und Ihre Rufnummer
          werden dort nach 30 Tagen gelöscht.
        </p>
        <p>
          Hinterlassen Sie bei Nina eine Anfrage oder einen Rückrufwunsch, wird er wie eine Anfrage
          über das Formular gespeichert, per E-Mail gemeldet und nach 30 Tagen gelöscht. Zu jedem
          Anruf speichere ich außerdem Zeitpunkt, Dauer, Kosten, einen kurzen Titel zum Inhalt sowie
          eine automatische Bewertung von Verlauf und Stimmung, nicht aber Ihre Rufnummer. Diese
          Angaben werden nach 90 Tagen gelöscht.
        </p>
        <p>
          Bestellen Sie einen Weckruf, speichere ich Zimmernummer, Nachname, Weckzeit und die
          Rufnummer, unter der Nina Sie weckt. Die Rufnummer lösche ich aus meiner Datenbank, sobald
          Nina Sie erreicht hat oder das Team den Weckruf übernimmt, die übrigen Angaben sieben Tage
          nach der Weckzeit. Auch der Weckanruf läuft über Telnyx und ElevenLabs. Erreicht Nina Sie
          nicht, gehen Zimmernummer, Nachname und Weckzeit per E-Mail an das Team. Diese E-Mails
          lösche ich nach 30 Tagen. Nach einem technischen Fehler bleiben die Angaben samt Rufnummer
          bis zu 14 Tage im Fehlerprotokoll.
        </p>
        <p>
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, mein berechtigtes Interesse, Ihr Anliegen
          am Telefon entgegenzunehmen.
        </p>
      </LegalSection>

      <LegalSection title="Fehlerberichte">
        <p>
          Tritt auf der Website oder auf dem Server ein Fehler auf, geht ein Bericht an Sentry. Die
          Daten liegen dort in der EU. Der Bericht beschreibt den Fehler und den Browser, enthält
          aber weder Ihre IP-Adresse noch Formularinhalte oder Cookies.
        </p>
        <p>
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, mein berechtigtes Interesse an einer
          fehlerfreien Website.
        </p>
      </LegalSection>

      <LegalSection title="Anbieter außerhalb der EU">
        <p>
          Google, Telnyx, ElevenLabs, Anthropic und Sentry haben ihren Sitz oder ihre
          Muttergesellschaft in den USA. Google, Telnyx, ElevenLabs und Sentry sind nach dem EU-US
          Data Privacy Framework zertifiziert. Für Anthropic stützt sich die Übermittlung auf
          Standardvertragsklauseln der EU-Kommission.
        </p>
      </LegalSection>

      <LegalSection title="Ihre Rechte">
        <p>Sie haben das Recht auf</p>
        <ul>
          <li>Auskunft über die Daten, die ich zu Ihnen gespeichert habe,</li>
          <li>Berichtigung falscher Daten,</li>
          <li>Löschung Ihrer Daten,</li>
          <li>Einschränkung der Verarbeitung,</li>
          <li>Datenübertragbarkeit</li>
          <li>
            und Widerspruch gegen eine Verarbeitung, die auf meinem berechtigten Interesse beruht.
          </li>
        </ul>
        <p>
          Schreiben Sie mir dafür einfach eine E-Mail. Außerdem können Sie sich bei einer
          Datenschutzaufsichtsbehörde beschweren. Für mich zuständig ist der Landesbeauftragte für
          den Datenschutz Niedersachsen.
        </p>
      </LegalSection>

      <p className="mt-12 text-[0.9rem]">Stand: Dezember 2026</p>
    </LegalPage>
  );
}
