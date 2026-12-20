import { brand } from '@dopotluck/shared';
import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="px-4 pb-8 pt-4 text-center text-sm text-ink-muted">
      <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-semibold">
        <Link href="/privacy" className="hover:text-brand">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-brand">
          Terms
        </Link>
        <Link href="/contact" className="hover:text-brand">
          Contact us
        </Link>
      </nav>
      <p className="mt-2">© 2026 {brand.name} · Lewis Center, Ohio, USA</p>
    </footer>
  );
}
