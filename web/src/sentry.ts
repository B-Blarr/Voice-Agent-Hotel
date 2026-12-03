import * as Sentry from '@sentry/react';

/**
 * Sends errors in the browser to Sentry (EU region), but only in builds that
 * know a DSN. The team area shows guests' names and phone numbers, so no user,
 * no cookies and no request bodies go into an error report.
 */
export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) {
    return;
  }
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
    },
  });
}
