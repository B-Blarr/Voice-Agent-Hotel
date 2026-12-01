import { Link } from 'react-router';

/** Shown for every address the app does not know. */
export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4">
      <p className="font-serif text-2xl font-semibold text-forest-900">Hotel Elmblick</p>
      <h1 className="mt-6 font-serif text-4xl font-semibold text-forest-900">
        Seite nicht gefunden
      </h1>
      <p className="mt-3 text-lg text-ink/75">
        Unter dieser Adresse gibt es keine Seite. Prüf die Adresse oder geh zurück zur Startseite.
      </p>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-medium">
        <Link to="/" className="text-forest-700 hover:underline">
          Zur Startseite
        </Link>
        <Link to="/team" className="text-forest-700 hover:underline">
          Zum Teambereich
        </Link>
      </div>
    </main>
  );
}
