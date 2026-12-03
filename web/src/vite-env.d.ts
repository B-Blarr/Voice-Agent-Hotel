/** Values that Vite reads from the .env files at build time. */
interface ImportMetaEnv {
  /** DSN of the Sentry project elmblick-web. Without it, the app sends no errors. */
  readonly VITE_SENTRY_DSN?: string;
}
