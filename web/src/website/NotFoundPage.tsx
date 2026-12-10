import { Link } from 'react-router';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { PageIntro } from './PageIntro';

/** Shown for every address the website does not know, with the way back to the hotel. */
export function NotFoundPage() {
  return (
    <>
      <title>Seite nicht gefunden | Hotel Elmblick</title>
      <PageIntro title="Seite nicht gefunden">
        Unter dieser Adresse gibt es keine Seite. Vielleicht hat sich beim Eintippen ein Fehler
        eingeschlichen.
      </PageIntro>
      <Container className="flex flex-wrap items-center gap-x-6 gap-y-4 pb-26">
        <Link to="/" className={buttonClasses('dark')}>
          Zur Startseite
        </Link>
        <Link to="/zimmer" className="text-forest-700 underline">
          Zimmer und Preise
        </Link>
      </Container>
    </>
  );
}
