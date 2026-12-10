/** Shown instead of a blank page when the app crashes. Worded for guests and team alike. */
export function ErrorFallback() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4">
      <p className="font-serif text-2xl font-semibold text-forest-900">Hotel Elmblick</p>
      <h1 className="mt-6 font-serif text-4xl font-semibold text-forest-900">
        Etwas ist schiefgelaufen
      </h1>
      <p className="mt-3 text-lg text-ink/75">
        Der Fehler wurde gemeldet. Bitte die Seite neu laden.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 self-start rounded-md bg-forest-700 px-4 py-2 font-medium text-white hover:bg-forest-900"
      >
        Seite neu laden
      </button>
    </main>
  );
}
