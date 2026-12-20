import { SUPPORT_EMAIL } from '@dopotluck/shared';
import type { Metadata } from 'next';

import { PageShell } from '@/components/page-shell';

import { ContactForm } from './contact-form';

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'Questions, feedback or a problem with dopotluck? Send us a message.',
};

export default function ContactPage() {
  return (
    <PageShell
      title="Contact us"
      intro={
        <p>
          Questions, ideas or something not working? Send us a message and we&rsquo;ll reply by
          email. You can also write to{' '}
          <a className="font-semibold text-brand hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      }
    >
      <ContactForm />
      <p className="mt-4 text-sm text-ink-muted">
        We use what you send only to answer you. See our{' '}
        <a className="font-semibold text-brand hover:underline" href="/privacy">
          privacy policy
        </a>
        .
      </p>
    </PageShell>
  );
}
