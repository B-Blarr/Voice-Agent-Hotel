import { describe, expect, it } from 'vitest';
import { checkStay, defaultStay, isoDate, stayFromParams, stayToParams } from './stay';

describe('checkStay', () => {
  it.each([
    [{ arrival: isoDate(-1) }, 'Die Anreise liegt in der Vergangenheit.'],
    [
      { arrival: isoDate(366), departure: isoDate(368) },
      'Anfragen sind bis ein Jahr im Voraus möglich.',
    ],
    [{ departure: isoDate(14) }, 'Die Abreise muss nach der Anreise liegen.'],
    [{ departure: isoDate(45) }, 'Online sind höchstens 30 Nächte möglich.'],
  ])('uses the rules of the API for %o', (changes, message) => {
    expect(checkStay({ ...defaultStay(), ...changes })).toBe(message);
  });

  it('accepts the stay the form starts with', () => {
    expect(checkStay(defaultStay())).toBe('');
  });
});

describe('stayFromParams', () => {
  it('reads back what stayToParams wrote', () => {
    const stay = { ...defaultStay(), children: 2, babies: 1, separateBeds: true };

    expect(stayFromParams(stayToParams(stay))).toEqual(stay);
  });

  it('falls back to the defaults for counts the form does not offer', () => {
    const params = new URLSearchParams(
      'anreise=2027-03-14&abreise=2027-03-16&erwachsene=9&kinder=x',
    );

    expect(stayFromParams(params)).toMatchObject({ adults: 2, children: 0 });
  });

  it('gives no stay without dates', () => {
    expect(stayFromParams(new URLSearchParams('erwachsene=2'))).toBeNull();
  });
});
