type StatusFilterProps<Status extends string> = {
  statuses: Status[];
  selected: Status;
  formatStatus: (status: Status) => string;
  onSelect: (status: Status) => void;
};

/** A row of buttons that switches a list between its statuses. */
export function StatusFilter<Status extends string>({
  statuses,
  selected,
  formatStatus,
  onSelect,
}: StatusFilterProps<Status>) {
  return (
    <div
      role="group"
      aria-label="Status"
      className="inline-flex rounded-md border border-limestone-300 bg-white p-0.5"
    >
      {statuses.map((status) => (
        <button
          key={status}
          type="button"
          aria-pressed={status === selected}
          onClick={() => onSelect(status)}
          className="rounded px-3 py-1 text-sm text-ink/75 hover:text-forest-900 aria-pressed:bg-forest-700 aria-pressed:text-white"
        >
          {formatStatus(status)}
        </button>
      ))}
    </div>
  );
}
