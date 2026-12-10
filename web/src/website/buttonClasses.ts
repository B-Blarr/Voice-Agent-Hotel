const BASE_CLASSES =
  'inline-flex min-h-12 items-center justify-center rounded-md px-5.5 leading-[normal] font-medium active:translate-y-px aria-disabled:cursor-progress aria-disabled:opacity-75 motion-safe:transition-[color,background-color,border-color] motion-safe:duration-200';

const VARIANT_CLASSES = {
  dark: 'bg-forest-700 text-white hover:bg-ochre',
  light: 'bg-ochre-100 text-forest-900 hover:bg-ochre-200',
};

/**
 * The classes of a button on the website, for a button or for a link that looks like one.
 * @param variant dark on light backgrounds, light on the dark green ones
 */
export function buttonClasses(variant: keyof typeof VARIANT_CLASSES) {
  return `${BASE_CLASSES} ${VARIANT_CLASSES[variant]}`;
}
