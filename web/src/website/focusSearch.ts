/** Scrolls to the search bar and puts the cursor into the arrival date. */
export function focusSearch() {
  const arrival = document.querySelector<HTMLInputElement>('#suche input');
  arrival?.scrollIntoView({ block: 'center' });
  arrival?.focus({ preventScroll: true });
}
