import { NavLink, type NavLinkProps } from 'react-router';

type LineLinkProps = Omit<NavLinkProps, 'className'> & { className?: string };

const LINE_CLASSES =
  'relative after:absolute after:h-0.5 after:bg-ochre-100 after:opacity-0 hover:after:opacity-100 aria-[current=page]:after:opacity-100 motion-safe:after:transition-opacity motion-safe:after:duration-200';

/**
 * A link on a dark background that shows a light line on hover and while its
 * page is open. Where the line sits comes from the className of each use.
 */
export function LineLink({ className = '', ...props }: LineLinkProps) {
  return <NavLink className={`${LINE_CLASSES} ${className}`} {...props} />;
}
