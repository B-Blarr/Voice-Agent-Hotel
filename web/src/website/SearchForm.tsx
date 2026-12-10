import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { buttonClasses } from './buttonClasses';
import { Container } from './Container';
import { checkStay, defaultStay, isoDate, nextDay, stayToParams, type Stay } from './stay';

const FIELD_CLASSES =
  'min-h-12 w-full min-w-0 cursor-pointer rounded-md border border-white/45 bg-white/8 px-3 text-[1.0625rem] leading-[normal] text-white lining-nums tabular-nums [color-scheme:dark] hover:border-white/60 hover:bg-white/14 focus:border-ochre-100 focus:bg-white/16 motion-safe:transition-[color,background-color,border-color] motion-safe:duration-200';

/**
 * A label and its field. The label is a span tied to the field by aria-labelledby,
 * so hovering the text does not light up the field.
 */
function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className: string;
  children: (labelId: string) => ReactNode;
}) {
  const labelId = useId();
  return (
    <div className={`flex flex-col gap-1 text-[0.95rem] text-white/82 ${className}`}>
      <span id={labelId}>
        {hint ? `${label} ` : label}
        {hint && (
          <small className="text-[0.85rem] text-white/70 lining-nums tabular-nums">{hint}</small>
        )}
      </span>
      {children(labelId)}
    </div>
  );
}

/** Opens the calendar on a click anywhere in a date field, not only on its icon. */
function openPicker(field: HTMLInputElement) {
  try {
    field.showPicker();
  } catch {
    // Some browsers only open the picker from the icon. The field still works.
  }
}

/** A select for a number of guests, with its own chevron instead of the browser's arrow. */
function CountSelect({
  labelId,
  value,
  min,
  max,
  onChange,
}: {
  labelId: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="relative">
      <select
        aria-labelledby={labelId}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={`${FIELD_CLASSES} appearance-none pr-11`}
      >
        {Array.from({ length: max - min + 1 }, (_, index) => min + index).map((count) => (
          <option key={count}>{count}</option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        width="12"
        height="8"
        viewBox="0 0 12 8"
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2"
      >
        <path
          d="M1 1.5 6 6.5 11 1.5"
          fill="none"
          stroke="#fff"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/** A checkbox in the look of the search bar. The tick is drawn over the box once it is checked. */
function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="group flex cursor-pointer items-center gap-2.5 text-white select-none">
      <span className="relative flex">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer size-5 cursor-pointer appearance-none rounded border-[1.5px] border-white/55 group-hover:border-white group-hover:bg-white/10 checked:border-ochre-100 checked:bg-ochre-100 group-hover:checked:border-ochre-200 group-hover:checked:bg-ochre-200 motion-safe:transition-[color,background-color,border-color] motion-safe:duration-200"
        />
        <svg
          aria-hidden="true"
          width="12"
          height="10"
          viewBox="0 0 12 10"
          className="pointer-events-none absolute inset-0 m-auto hidden peer-checked:block"
        >
          <path
            d="M1.5 5.2 4.6 8.2 10.5 1.8"
            fill="none"
            stroke="#1d332d"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {label}
    </label>
  );
}

type SearchFormProps = {
  initialStay?: Stay;
  busy?: boolean;
  notice?: string;
};

/**
 * The dark search bar with dates and guests. It checks the stay like the API
 * does and then opens the rooms page with the stay in its address.
 * @param busy shows that the rooms page is asking the API, and blocks a second search
 * @param notice a message from the rooms page, for example that the API cannot be reached
 */
export function SearchForm({ initialStay, busy = false, notice = '' }: SearchFormProps) {
  const navigate = useNavigate();
  const titleId = useId();
  const [stay, setStay] = useState<Stay>(() => initialStay ?? defaultStay());
  const [error, setError] = useState('');

  function update(changes: Partial<Stay>) {
    setStay((current) => ({ ...current, ...changes }));
  }

  function changeArrival(arrival: string) {
    if (!arrival) {
      update({ arrival });
      return;
    }
    const earliest = nextDay(arrival);
    update({
      arrival,
      departure: !stay.departure || stay.departure < earliest ? earliest : stay.departure,
    });
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const problem = checkStay(stay);
    setError(problem);
    if (!problem) {
      navigate(`/zimmer?${stayToParams(stay)}`, { state: { showResults: true } });
    }
  }

  return (
    <div id="suche" className="bg-forest-900 text-white [--focus:var(--color-ochre-100)]">
      <Container>
        <form
          role="search"
          aria-labelledby={titleId}
          noValidate
          onSubmit={search}
          className="grid grid-cols-6 gap-3 pt-5 pb-6 lg:grid-cols-[1.2fr_1.2fr_0.8fr_0.8fr_0.8fr_auto] lg:items-end lg:gap-x-4"
        >
          <h2 id={titleId} className="sr-only">
            Freie Zimmer prüfen
          </h2>
          <Field label="Anreise" className="col-span-3 lg:col-span-1">
            {(labelId) => (
              <input
                type="date"
                aria-labelledby={labelId}
                min={isoDate(0)}
                max={isoDate(365)}
                value={stay.arrival}
                onChange={(event) => changeArrival(event.target.value)}
                onClick={(event) => openPicker(event.currentTarget)}
                className={`${FIELD_CLASSES} date-field pr-3.5`}
              />
            )}
          </Field>
          <Field label="Abreise" className="col-span-3 lg:col-span-1">
            {(labelId) => (
              <input
                type="date"
                aria-labelledby={labelId}
                min={stay.arrival ? nextDay(stay.arrival) : isoDate(1)}
                value={stay.departure}
                onChange={(event) => update({ departure: event.target.value })}
                onClick={(event) => openPicker(event.currentTarget)}
                className={`${FIELD_CLASSES} date-field pr-3.5`}
              />
            )}
          </Field>
          <Field label="Erwachsene" className="col-span-2 lg:col-span-1">
            {(labelId) => (
              <CountSelect
                labelId={labelId}
                value={stay.adults}
                min={1}
                max={4}
                onChange={(adults) => update({ adults })}
              />
            )}
          </Field>
          <Field label="Kinder" hint="3 bis 12 J." className="col-span-2 lg:col-span-1">
            {(labelId) => (
              <CountSelect
                labelId={labelId}
                value={stay.children}
                min={0}
                max={3}
                onChange={(children) => update({ children })}
              />
            )}
          </Field>
          <Field label="Babys" hint="bis 2 J." className="col-span-2 lg:col-span-1">
            {(labelId) => (
              <CountSelect
                labelId={labelId}
                value={stay.babies}
                min={0}
                max={1}
                onChange={(babies) => update({ babies })}
              />
            )}
          </Field>
          <div className="col-span-full flex flex-wrap gap-x-5 gap-y-2 lg:order-10">
            <Checkbox
              label="Getrennte Betten"
              checked={stay.separateBeds}
              onChange={(separateBeds) => update({ separateBeds })}
            />
            <Checkbox
              label="Barrierefreies Zimmer"
              checked={stay.accessible}
              onChange={(accessible) => update({ accessible })}
            />
          </div>
          <button
            type="submit"
            aria-disabled={busy || undefined}
            className={`col-span-full lg:col-span-1 ${buttonClasses('light')}`}
          >
            {busy ? 'Wird geprüft …' : 'Verfügbarkeit prüfen'}
          </button>
        </form>
        <p id="search-error" role="alert" tabIndex={-1} className="text-ochre-100 not-empty:pb-5">
          {error || notice}
        </p>
      </Container>
    </div>
  );
}
