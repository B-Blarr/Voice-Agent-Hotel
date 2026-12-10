import type { ReactNode } from 'react';
import { Container } from './Container';

/** The heading at the top of a page, with an optional lead text below it. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Container className="pt-14 pb-8">
      <h1
        tabIndex={-1}
        className="font-serif text-[length:clamp(2.4rem,5vw,3.4rem)] leading-[1.12] font-semibold text-forest-900"
      >
        {title}
      </h1>
      {children && (
        <p className="mt-3.5 max-w-[60ch] text-[1.2rem] text-pretty text-ink/72">{children}</p>
      )}
    </Container>
  );
}
