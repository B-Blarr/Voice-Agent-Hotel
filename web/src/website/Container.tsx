import type { ComponentProps } from 'react';

/** Centers the content of the website, at most 1440 pixels wide and with its side margins. */
export function Container({ className = '', ...props }: ComponentProps<'div'>) {
  return <div className={`mx-auto w-full max-w-page px-4 sm:px-8 ${className}`} {...props} />;
}
