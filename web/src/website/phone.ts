/** Nina's phone number from the build, so it never stands in the repository. */
export function phoneNumber(): string | undefined {
  return import.meta.env.VITE_PHONE_NUMBER?.trim() || undefined;
}

/**
 * The tel: link for a German number as it is written, so phones dial it from abroad as well.
 * @param number for example 05352 123456, which becomes tel:+495352123456
 */
export function phoneHref(number: string): string {
  const digits = number.replace(/[^\d+]/g, '');
  return `tel:${digits.startsWith('0') ? `+49${digits.slice(1)}` : digits}`;
}
