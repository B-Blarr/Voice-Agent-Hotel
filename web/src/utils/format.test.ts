import { describe, expect, it } from 'vitest';
import { formatDate } from './format';

describe('formatDate', () => {
  it('turns an ISO date into the German format', () => {
    expect(formatDate('2027-11-20')).toBe('20.11.2027');
  });
});