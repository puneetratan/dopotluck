import { SUPPORT_EMAIL } from '@dopotluck/shared';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageShell, Prose } from '@/components/page-shell';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: 'The terms for using the dopotluck app and website.',
};

const UPDATED = 'December 17, 2026';

export default function TermsPage() {
  const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
  return (
    <PageShell title="Terms and conditions" intro={<p>Last updated {UPDATED}</p>}>
      <Prose>
        <p>
          These terms are an agreement between you and DoPotluck, based in Lewis Center, Ohio, USA
          (&ldquo;dopotluck&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;), for using the dopotluck app
          and website (the &ldquo;service&rdquo;). By using the service, including RSVPing on the
          website, you agree to them. If you don&rsquo;t agree, please don&rsquo;t use the service.
          Our <Link href="/privacy">privacy policy</Link> explains how we handle your information.
        </p>

        <h2>1. What dopotluck is</h2>
        <p>
          dopotluck is a tool for planning events: creating invites, collecting RSVPs, organising
          who brings which dish, and chatting with guests. We are not the organiser of any event,
          and we are not a party to anything agreed between hosts and guests.
        </p>

        <h2>2. Your account</h2>
        <ul>
          <li>You must be at least 13 years old to use dopotluck.</li>
          <li>
            Give accurate information, keep access to your phone and sign-in accounts secure, and
            tell us if you think someone else is using your account. You&rsquo;re responsible for
            activity on your account.
          </li>
          <li>You can delete your account at any time in the app (Profile → Delete my account).</li>
        </ul>

        <h2>3. Your content</h2>
        <p>
          You keep ownership of what you add: event details, photos, messages, dish names and so on
          (&ldquo;your content&rdquo;). You give us a worldwide, non-exclusive, royalty-free licence
          to store, copy, display and send your content only as needed to run the service, for
          example to show your invite to your guests or create a link preview. This licence ends
          when the content is deleted, except for copies kept for a short time in backups or where
          the law requires.
        </p>
        <p>
          Only add content you have the right to share. Invite people you know, and don&rsquo;t add
          someone&rsquo;s contact details if they wouldn&rsquo;t expect you to.
        </p>

        <h2>4. Acceptable use</h2>
        <p>
          We do not tolerate objectionable content or abusive users. When using dopotluck, including
          group chat, you agree not to:
        </p>
        <ul>
          <li>
            harass, threaten, bully or hate on anyone, or post sexual, violent or otherwise
            objectionable content;
          </li>
          <li>send spam, chain messages or unwanted invites;</li>
          <li>pretend to be someone else, or mislead people about an event;</li>
          <li>
            use events to sell or promote anything illegal or dangerous, including alcohol or food
            sales where the law forbids it;
          </li>
          <li>break the law or anyone else&rsquo;s rights, including privacy and copyright;</li>
          <li>
            try to get into other people&rsquo;s accounts or data, overload or disrupt the service,
            or copy it with automated tools.
          </li>
        </ul>
        <p>
          You can report messages and block people in the app. We review reports, and we may remove
          content and suspend or close accounts that break these terms, normally within 24 hours of
          a report.
        </p>

        <h2>5. Food, allergies and events</h2>
        <p>
          dopotluck only helps people plan. Hosts and guests are responsible for their events,
          including the food served, its safety and preparation, allergens, alcohol, the venue, and
          everyone&rsquo;s conduct. Dietary notes and allergy information in the app are written by
          users and may be incomplete or wrong. Always check ingredients directly with whoever made
          a dish. We are not responsible for food allergies, illness, injury, loss or any other harm
          at or because of an event.
        </p>

        <h2>6. The service</h2>
        <ul>
          <li>
            dopotluck is free to use today. If we add paid features later, we&rsquo;ll show the
            price clearly before you pay, and nothing that is free today will start costing money
            without your agreement.
          </li>
          <li>
            We keep improving dopotluck, so features may change or stop. We&rsquo;ll try to give
            notice of big changes.
          </li>
          <li>
            Text messages and email invites are sent from your own phone or email app; your
            carrier&rsquo;s rates may apply.
          </li>
          <li>
            The service uses third-party services (such as maps and app stores), which have their
            own terms.
          </li>
          <li>
            The dopotluck name, logo, ant mascot, themes and app are ours. These terms don&rsquo;t
            give you rights to them, other than to use the service.
          </li>
        </ul>

        <h2>7. Disclaimers</h2>
        <p>
          The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. As far as the
          law allows, we make no warranties, express or implied, including that the service will be
          uninterrupted, error-free, or that messages, reminders or notifications will always
          arrive. Some places don&rsquo;t allow these exclusions, so they may not all apply to you.
        </p>

        <h2>8. Limit of liability</h2>
        <p>
          As far as the law allows, dopotluck is not liable for indirect, incidental, special,
          consequential or punitive damages, or for lost data, profits or goodwill, arising from
          your use of the service or any event. Our total liability for any claim is limited to the
          greater of US$50 or what you paid us in the 12 months before the claim. Nothing in these
          terms limits liability for death or personal injury caused by our negligence, fraud, or
          anything else that can&rsquo;t be limited by law.
        </p>
        <p>
          You agree to cover our reasonable costs from claims by others caused by your content, your
          event, or your breaking these terms.
        </p>

        <h2>9. Ending these terms</h2>
        <p>
          You can stop using dopotluck and delete your account at any time. We may suspend or close
          your account if you break these terms or to protect others. Sections 3 (the end of the
          licence), 5, 7, 8 and 11 continue after these terms end.
        </p>

        <h2>10. If you got the app from the Apple App Store</h2>
        <ul>
          <li>
            These terms are between you and DoPotluck only, not Apple. DoPotluck, not Apple, is
            responsible for the app and its content.
          </li>
          <li>
            Your licence to use the app is limited to Apple-branded devices you own or control, as
            the App Store terms allow (including Family Sharing).
          </li>
          <li>Apple has no obligation to provide maintenance or support for the app.</li>
          <li>
            If the app fails to meet a warranty that applies, you may notify Apple, and Apple will
            refund any purchase price. Apple has no other warranty obligation for the app.
          </li>
          <li>
            DoPotluck, not Apple, is responsible for handling claims about the app, including
            product liability claims, claims that it fails to meet legal or regulatory requirements,
            consumer-protection and privacy claims, and claims that it infringes someone&rsquo;s
            intellectual property.
          </li>
          <li>
            You confirm that you are not in a country under a U.S. Government embargo or designated
            as &ldquo;terrorist supporting&rdquo;, and not on any U.S. Government list of prohibited
            or restricted parties.
          </li>
          <li>
            Apple and its subsidiaries are third-party beneficiaries of these terms and may enforce
            them against you.
          </li>
        </ul>
        <p>
          If you got the app from Google Play, Google&rsquo;s terms for Play apply alongside these.
        </p>

        <h2>11. Law and disputes</h2>
        <p>
          These terms are governed by the laws of the State of Ohio, USA, without regard to its
          conflict-of-law rules. Disputes will be handled in the state or federal courts located in
          Ohio, unless the law where you live gives you the right to bring them locally. Before
          going to court, please email us so we can try to resolve it.
        </p>

        <h2>12. Changes and other terms</h2>
        <p>
          We may update these terms. We&rsquo;ll change the date at the top, and for important
          changes we&rsquo;ll let you know in the app before they take effect. If you keep using
          dopotluck after that, the new terms apply. If any part of these terms can&rsquo;t be
          enforced, the rest still applies. Not enforcing a part of these terms doesn&rsquo;t mean
          we give up the right to later.
        </p>

        <h2>13. Contact</h2>
        <p>
          DoPotluck, Lewis Center, Ohio, USA. Email {mail} or use our{' '}
          <Link href="/contact">contact form</Link>.
        </p>
      </Prose>
    </PageShell>
  );
}
