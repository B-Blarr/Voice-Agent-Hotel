import { Link } from 'react-router';

/** Placeholder for the public hotel website, which will live at the root address. */
export function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4">
      <h1 className="font-serif text-5xl font-semibold text-forest-900">Hotel Elmblick</h1>
      <p className="mt-3 text-lg text-ink/75">Die Website des Hotels entsteht gerade.</p>
      <Link to="/team" className="mt-6 self-start font-medium text-forest-700 hover:underline">
        Zum Teambereich
      </Link>
    </main>
  );
}
