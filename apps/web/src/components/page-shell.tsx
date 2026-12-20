import { brand } from '@dopotluck/shared';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** The frame for the site's own pages (privacy, terms, contact): logo, title, a white card. */
export function PageShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8 sm:py-12">
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <Link href="/" className="flex items-center gap-3 self-start">
          <Image src="/icon.png" alt="" width={40} height={40} className="rounded-xl" />
          <span className="text-xl font-bold text-brand">{brand.name}</span>
        </Link>
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
          {intro ? <div className="text-ink-muted">{intro}</div> : null}
        </header>
        <section className="rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
          {children}
        </section>
      </div>
    </main>
  );
}

/** Headings, paragraphs and lists for long text, without a typography plugin. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 leading-relaxed [&_a]:font-semibold [&_a]:text-brand [&_a:hover]:underline [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-2 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_li+li]:mt-1">
      {children}
    </div>
  );
}
