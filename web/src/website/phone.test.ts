import { describe, expect, it } from 'vitest';
import { phoneHref } from './phone';

describe('phoneHref', () => {
  it('dials a German number with the country code', () => {
    expect(phoneHref('05352 123456')).toBe('tel:+495352123456');
  });

  it('keeps a number that already has one', () => {
    expect(phoneHref('+49 5352 123456')).toBe('tel:+495352123456');
  });
});
