/** Values that Vite reads from the .env files at build time. */
interface ImportMetaEnv {
  /** DSN of the Sentry project elmblick-web. Without it, the app sends no errors. */
  readonly VITE_SENTRY_DSN?: string;
  /** Nina's phone number as it is written, like 05352 123456. Without it, the footer says it follows. */
  readonly VITE_PHONE_NUMBER?: string;
}
