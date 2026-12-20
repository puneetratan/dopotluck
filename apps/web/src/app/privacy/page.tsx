import { SUPPORT_EMAIL } from '@dopotluck/shared';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageShell, Prose } from '@/components/page-shell';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What dopotluck collects, why, who can see it, and how to delete it.',
};

const UPDATED = 'December 17, 2026';

export default function PrivacyPage() {
  const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
  return (
    <PageShell title="Privacy policy" intro={<p>Last updated {UPDATED}</p>}>
      <Prose>
        <p>
          dopotluck helps you plan potlucks and parties: invite people, collect RSVPs and sort out
          who brings what. This policy explains what information we collect when you use the
          dopotluck app or website, why, who can see it, and the choices you have. In short: we
          collect what the app needs to run your events, we don&rsquo;t sell your information, and
          we don&rsquo;t show ads.
        </p>
        <p>
          dopotluck is run by DoPotluck, based in Lewis Center, Ohio, USA (&ldquo;we&rdquo;,
          &ldquo;us&rdquo;). Questions about this policy: {mail}.
        </p>

        <h2>What we collect</h2>
        <h3>Your account</h3>
        <ul>
          <li>
            Your <strong>phone number</strong>, if you sign in with it. We send a one-time code by
            text message to check it&rsquo;s yours.
          </li>
          <li>
            If you sign in with <strong>Apple or Google</strong>: your name and email address as
            they share them with us. With Apple you can choose to hide your email.
          </li>
          <li>
            Your <strong>name</strong> as you want hosts and guests to see it, and if you add them,
            your dietary preferences, language and time zone.
          </li>
        </ul>

        <h3>Events and what happens in them</h3>
        <ul>
          <li>
            Events you create: title, description, date and time, place and address (with its map
            position), theme, cover photo, menu and dishes, and settings such as who sees the
            address.
          </li>
          <li>
            Guest responses: name, whether they&rsquo;re coming, how many adults and kids, names of
            the people they bring, dietary notes, and dishes they sign up for.
          </li>
          <li>Event updates, group chat messages, and reminders you send.</li>
          <li>People you block, and reports you make about messages.</li>
        </ul>

        <h3>People you invite</h3>
        <p>
          When you invite someone from your phone&rsquo;s contacts, we save only the name and the
          phone number or email address of the people you pick, so the invite and their RSVP stay
          together. <strong>We never upload your address book.</strong> The invite itself is sent
          from your own Messages or email app, not by us.
        </p>

        <h3>Your device</h3>
        <ul>
          <li>
            A notification token and your device type (iPhone or Android), so we can send the push
            notifications you&rsquo;ve allowed. You choose which kinds in the app&rsquo;s settings.
          </li>
          <li>
            Photos only when you pick one (for example, an event cover). The app doesn&rsquo;t use
            your camera or microphone, and doesn&rsquo;t track your location: places come from what
            you type in the location field.
          </li>
        </ul>

        <h3>The website</h3>
        <ul>
          <li>
            Guests can RSVP on the website without an account. When someone answers through a shared
            group link, a cookie remembers their personal invite on that browser, so they can change
            their answer later. We use no advertising or tracking cookies.
          </li>
          <li>
            If you use our <Link href="/contact">contact form</Link>: your name, email address and
            message, and a scrambled (one-way) code made from your network address, used only to
            stop repeated sending.
          </li>
          <li>
            Like most websites, our hosting provider keeps short-lived server logs (such as network
            address and browser type) for security and to fix problems.
          </li>
        </ul>

        <h2>How we use it</h2>
        <ul>
          <li>
            To run the service: sign you in, show events to the right people, send invites, RSVPs,
            reminders and notifications.
          </li>
          <li>To keep it safe: prevent spam and abuse, and act on reports.</li>
          <li>To answer you when you contact us.</li>
          <li>To fix problems and improve dopotluck.</li>
        </ul>
        <p>
          We don&rsquo;t sell your personal information, share it for advertising, or use it to
          build profiles about you.
        </p>

        <h2>Who can see what</h2>
        <ul>
          <li>
            <strong>Hosts</strong> see their guests&rsquo; responses, head counts, plus-ones,
            dietary notes and dishes, and the contact details they entered for the people they
            invited.
          </li>
          <li>
            <strong>Guests</strong> see the event details, who is bringing what, how many are going,
            and the address according to the host&rsquo;s setting (for example, only after RSVPing
            Going).
          </li>
          <li>
            <strong>Anyone with an invite link</strong> can open that event&rsquo;s invite page and
            RSVP. Only share links with people you want to invite.
          </li>
          <li>
            <strong>Group chat</strong> is visible to the event&rsquo;s hosts and to guests who said
            Going or Maybe. Hosts can remove messages.
          </li>
          <li>
            <strong>Cover photos</strong> are stored at a web address so invites and link previews
            can show them. Anyone who has that address can view the photo.
          </li>
        </ul>

        <h2>Services that help us run dopotluck</h2>
        <p>
          These companies process information for us, only to provide their service, under their own
          security and privacy commitments:
        </p>
        <ul>
          <li>Supabase: database, file storage and sign-in.</li>
          <li>Vercel: hosting for this website.</li>
          <li>Expo, Apple and Google: delivering push notifications.</li>
          <li>Apple and Google: Sign in with Apple and Google sign-in, if you use them.</li>
          <li>
            Google Maps Platform: place suggestions, from what you type in the location field.
          </li>
          <li>A text-message provider: sending sign-in codes.</li>
          <li>An email provider: delivering contact-form messages to our team.</li>
        </ul>
        <p>
          Our data is stored in the United States. We may also share information if the law requires
          it, to protect people&rsquo;s safety, or as part of a sale or merger of dopotluck (in
          which case this policy keeps applying).
        </p>

        <h2>How long we keep it, and deleting your account</h2>
        <p>
          We keep your information while your account is open. You can delete your account at any
          time in the app: <strong>Profile → Delete my account</strong>. That permanently removes:
        </p>
        <ul>
          <li>your account, profile, notification tokens and notifications;</li>
          <li>events you host, with their guest lists, menus, updates and chat;</li>
          <li>your group chat messages.</li>
        </ul>
        <p>
          On other people&rsquo;s events, your RSVP stays as &ldquo;Former guest&rdquo; without your
          name or contact details, so the host&rsquo;s head count stays right. To have anything else
          removed, such as a photo you uploaded, email {mail}.
        </p>
        <p>
          Website guests without an account can ask the host to remove them, or contact us.
          Contact-form messages are kept up to two years, then deleted. Reports are kept as long as
          needed to keep the community safe.
        </p>

        <h2>Your choices and rights</h2>
        <ul>
          <li>Change your name and settings in the app at any time.</li>
          <li>
            Turn each kind of notification on or off in the app, or all of them in your
            phone&rsquo;s settings.
          </li>
          <li>Block people and report messages in group chat.</li>
          <li>
            Ask us for a copy of your information, or to correct or delete it, by emailing {mail}.
            Depending on where you live (for example, California or the European Union), you may
            have these and other rights by law. We won&rsquo;t treat you differently for using them.
          </li>
        </ul>

        <h2>Children</h2>
        <p>
          dopotluck isn&rsquo;t meant for children under 13, and we don&rsquo;t knowingly collect
          their information. If you think a child has given us information, contact us and we will
          delete it.
        </p>

        <h2>Security</h2>
        <p>
          Information is encrypted in transit, access is limited by strict rules in our database,
          and our team&rsquo;s access is limited to what&rsquo;s needed to run and support the
          service. No system is perfectly secure, but we work to protect your information and will
          tell you if a breach affects you, as the law requires.
        </p>

        <h2>Changes to this policy</h2>
        <p>
          If we change this policy, we&rsquo;ll update the date at the top. For important changes,
          we&rsquo;ll also let you know in the app before they take effect.
        </p>

        <h2>Contact</h2>
        <p>
          DoPotluck, Lewis Center, Ohio, USA. Email {mail} or use our{' '}
          <Link href="/contact">contact form</Link>.
        </p>
      </Prose>
    </PageShell>
  );
}
