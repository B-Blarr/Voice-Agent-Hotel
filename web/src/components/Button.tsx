import type { ComponentProps } from 'react';

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary';
};

const VARIANT_CLASSES = {
  primary: 'bg-forest-700 text-white hover:bg-forest-900',
  secondary: 'border border-limestone-300 bg-white text-forest-900 hover:bg-forest-100',
};

/** A button in the look of the team area. Every other prop goes straight to the HTML button. */
export function Button({
  variant = 'secondary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`rounded-md px-3 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
