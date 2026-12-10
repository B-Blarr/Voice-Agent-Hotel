import type { ReactNode } from 'react';
import { Container } from './Container';

/** The frame of the legal notice and the privacy policy: one narrow column of text. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Container className="pt-14 pb-26">
      <title>{`${title} | Hotel Elmblick`}</title>
      <h1
        tabIndex={-1}
        className="font-serif text-[length:clamp(2.4rem,5vw,3.4rem)] leading-[1.12] font-semibold text-forest-900"
      >
        {title}
      </h1>
      {children}
    </Container>
  );
}

/** A section of a legal page. Its paragraphs and lists get their spacing from here. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="[&_li+li]:mt-1 [&_p]:mt-3 [&_p]:max-w-[65ch] [&_ul]:mt-3 [&_ul]:max-w-[65ch] [&_ul]:list-disc [&_ul]:pl-[1.2em]">
      <h2 className="mt-12 font-serif text-[length:clamp(1.4rem,1.1rem+1vw,1.8rem)] leading-[1.12] font-semibold text-forest-900">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A link inside running text, underlined as in the rest of the page. */
export function TextLink(props: { href: string; children: ReactNode }) {
  return <a className="text-forest-700 underline" {...props} />;
}
