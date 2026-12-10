import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { formatDateRange, formatEuro, formatGuests } from '../utils/format';
import { PublicApiError, RoomTakenError, sendBookingRequest, type ContactDetails } from './api';
import { buttonClasses } from './buttonClasses';
import type { RoomContent } from './rooms';
import { describeStay, nightsBetween, type Stay } from './stay';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9 ()/-]{5,30}$/;
const FORM_FIELDS = ['name', 'phone', 'email', 'wishes'];

const INPUT_CLASSES =
  'min-h-12 rounded-md border border-[#857b65] bg-white px-3 py-2.5 text-[1.0625rem] leading-[normal] font-normal text-ink lining-nums tabular-nums aria-invalid:border-2 aria-invalid:border-[#9b2c1f]';

type Problem = { message: string; fields: string[] };

/**
 * Checks the form with the rules of the API and names the fields at fault.
 * @returns the problem, or null if the request can be sent
 */
function checkContact(contact: ContactDetails): Problem | null {
  if (!contact.name) {
    return { message: 'Bitte geben Sie Ihren Namen an.', fields: ['name'] };
  }
  if (!contact.phone && !contact.email) {
    return {
      message: 'Bitte geben Sie eine Telefonnummer oder eine E-Mail-Adresse an.',
      fields: ['phone', 'email'],
    };
  }
  if (contact.phone && !PHONE_PATTERN.test(contact.phone)) {
    return { message: 'Bitte geben Sie die Telefonnummer nur mit Ziffern an.', fields: ['phone'] };
  }
  if (contact.email && !EMAIL_PATTERN.test(contact.email)) {
    return { message: 'Diese E-Mail-Adresse sieht nicht vollständig aus.', fields: ['email'] };
  }
  return null;
}

/** Reads the form fields, without the spaces around them. */
function readContact(form: HTMLFormElement): ContactDetails {
  const data = new FormData(form);
  const value = (name: string) => String(data.get(name) ?? '').trim();
  return {
    name: value('name'),
    phone: value('phone'),
    email: value('email'),
    wishes: value('wishes'),
    homepage: value('homepage'),
  };
}

/** The stay, the guests and the price, repeated above the form and in the confirmation. */
function stayLine(stay: Stay, totalPrice: number) {
  return `${describeStay(stay)}, ${formatEuro(totalPrice)} inklusive Frühstück`;
}

type RequestFormProps = {
  room: RoomContent;
  stay: Stay;
  totalPrice: number;
  onSent: () => void;
  onTaken: () => void;
};

/**
 * The form under a free room. It checks the fields like the API does, marks
 * the ones at fault and moves the focus to the first of them.
 */
export function RequestForm({ room, stay, totalPrice, onSent, onTaken }: RequestFormProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    heading.current?.scrollIntoView({ block: 'center' });
    heading.current?.focus({ preventScroll: true });
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const form = event.currentTarget;
    const contact = readContact(form);
    const found = checkContact(contact);
    setProblem(found);
    if (found) {
      form.querySelector<HTMLElement>(`[name="${found.fields[0]}"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await sendBookingRequest(stay, room.code, contact);
      onSent();
    } catch (error) {
      setBusy(false);
      if (error instanceof RoomTakenError) {
        onTaken();
      } else if (error instanceof PublicApiError) {
        const field = error.field && FORM_FIELDS.includes(error.field) ? error.field : null;
        setProblem({ message: error.message, fields: field ? [field] : [] });
      }
    }
  }

  const invalid = (name: string) => problem?.fields.includes(name) || undefined;
  const describedBy = (name: string, base = '') =>
    [base, invalid(name) && 'request-error'].filter(Boolean).join(' ') || undefined;

  return (
    <div
      id="request"
      className="col-span-full rounded-lg border border-limestone-300 bg-paper px-4 py-6 sm:p-8 lg:order-3"
    >
      <h3
        ref={heading}
        tabIndex={-1}
        className="font-serif text-[1.5rem] leading-[1.12] font-semibold text-forest-900"
      >
        Ihre Anfrage für {room.article} {room.name}
      </h3>
      <p className="mt-1.5 text-ink/72 lining-nums tabular-nums">{stayLine(stay, totalPrice)}</p>
      <form noValidate onSubmit={send} className="mt-6 grid max-w-[760px] gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1 font-medium md:col-span-2">
          Name
          <input
            name="name"
            autoComplete="name"
            maxLength={100}
            aria-required="true"
            aria-invalid={invalid('name')}
            aria-describedby={describedBy('name')}
            className={INPUT_CLASSES}
          />
        </label>
        <p id="contact-hint" className="mt-1 -mb-1 text-[0.95rem] text-ink/72 md:col-span-2">
          Damit wir Sie erreichen: Telefon oder E-Mail, eins von beiden genügt.
        </p>
        <label className="flex flex-col gap-1 font-medium">
          Telefon
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={30}
            aria-invalid={invalid('phone')}
            aria-describedby={describedBy('phone', 'contact-hint')}
            className={INPUT_CLASSES}
          />
        </label>
        <label className="flex flex-col gap-1 font-medium">
          E-Mail
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            aria-invalid={invalid('email')}
            aria-describedby={describedBy('email', 'contact-hint')}
            className={INPUT_CLASSES}
          />
        </label>
        <label className="flex flex-col gap-1 font-medium md:col-span-2">
          <span>
            Wünsche <span className="text-[0.95rem] font-normal text-ink/72">(optional)</span>
          </span>
          <textarea
            name="wishes"
            maxLength={500}
            aria-invalid={invalid('wishes')}
            aria-describedby={describedBy('wishes')}
            className={`${INPUT_CLASSES} min-h-[110px] resize-y`}
          />
        </label>
        <div aria-hidden="true" inert className="absolute -left-[10000px] size-px overflow-hidden">
          <label>
            Homepage
            <input name="homepage" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <p id="request-error" role="alert" className="text-[#9b2c1f] md:col-span-2">
          {problem?.message}
        </p>
        <div className="flex flex-col items-start gap-2.5 md:col-span-2">
          <button type="submit" aria-disabled={busy || undefined} className={buttonClasses('dark')}>
            {busy ? 'Wird gesendet …' : 'Anfrage senden'}
          </button>
          <p className="text-[0.875rem] text-ink/72">
            Hinweis: Hotel Elmblick ist ein fiktives Hotel.
          </p>
        </div>
      </form>
    </div>
  );
}

/** One line of the overview in the confirmation: the label in its own column, on small screens above the value. */
function OverviewRow({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`col-span-full grid grid-cols-subgrid items-baseline ${className}`}>
      <dt className="text-ink/72">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * The confirmation that replaces the form once the request has arrived. It lists
 * the request like a receipt, so each detail can be found at a glance.
 */
export function RequestSent({
  room,
  stay,
  totalPrice,
}: Omit<RequestFormProps, 'onSent' | 'onTaken'>) {
  const panel = useRef<HTMLDivElement>(null);
  const nights = nightsBetween(stay.arrival, stay.departure);
  const features = [
    stay.separateBeds && 'getrennte Betten',
    stay.accessible && 'barrierefrei',
  ].filter(Boolean);

  useEffect(() => {
    panel.current?.focus();
  }, []);

  return (
    <div
      ref={panel}
      role="status"
      tabIndex={-1}
      className="col-span-full max-w-[760px] rounded-lg bg-forest-100 p-6 lg:order-3"
    >
      <h3 className="font-serif text-[1.45rem] leading-[1.12] font-semibold text-forest-900">
        Danke, Ihre Anfrage ist angekommen
      </h3>
      <dl className="mt-4 grid gap-x-6 gap-y-2 xs:grid-cols-[auto_1fr] xs:gap-y-1.5 lining-nums tabular-nums">
        <OverviewRow label="Zimmer">{room.name}</OverviewRow>
        <OverviewRow label="Zeitraum">{formatDateRange(stay.arrival, stay.departure)}</OverviewRow>
        <OverviewRow label="Gäste">
          {formatGuests(stay.adults, stay.children, stay.babies)}
        </OverviewRow>
        {features.length > 0 && (
          <OverviewRow label="Ausstattung">{features.join(', ')}</OverviewRow>
        )}
        <OverviewRow label="Preis" className="mt-2 border-t border-forest-700/20 pt-3">
          <span className="font-serif text-[1.45rem] leading-[normal] font-semibold text-forest-900">
            {formatEuro(totalPrice)}
          </span>
          <span className="block text-[0.95rem] text-ink/72">
            {nights === 1 ? '1 Nacht' : `${nights} Nächte`}, Frühstück inklusive
          </span>
        </OverviewRow>
      </dl>
      <p className="mt-4">Da Hotel Elmblick ein fiktives Hotel ist, wird daraus keine Buchung.</p>
    </div>
  );
}
