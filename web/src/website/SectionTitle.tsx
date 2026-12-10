import type { ComponentProps } from 'react';

type SectionTitleProps = ComponentProps<'h2'> & { onDark?: boolean };

/** The large heading of a section, in dark green or in white on a photo. */
export function SectionTitle({ onDark = false, className = '', ...props }: SectionTitleProps) {
  return (
    <h2
      className={`font-serif text-[length:clamp(1.9rem,4vw,2.6rem)] leading-[1.12] font-semibold ${onDark ? 'text-white' : 'text-forest-900'} ${className}`}
      {...props}
    />
  );
}
