import { z } from 'zod';

/** Where people reach the team. Also the reply address on contact-form emails. */
export const SUPPORT_EMAIL = 'support@dopotluck.com';

/** Contact form topics, in the order shown. Keep in step with contact_messages.topic. */
export const CONTACT_TOPICS = [
  { value: 'help', label: 'Help using dopotluck' },
  { value: 'feedback', label: 'Feedback or an idea' },
  { value: 'privacy', label: 'Privacy or my data' },
  { value: 'report', label: 'Report a problem or abuse' },
  { value: 'other', label: 'Something else' },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]['value'];

export const CONTACT_MESSAGE_MAX = 4000;

/** The Contact us form, with the same limits the database checks. */
export const contactInput = z.object({
  name: z.string().trim().min(1, 'Please tell us your name.').max(80, 'That name is too long.'),
  email: z
    .string()
    .trim()
    .max(254, 'That email is too long.')
    .pipe(z.email('Please check your email address.')),
  topic: z.enum(CONTACT_TOPICS.map((t) => t.value) as [ContactTopic, ...ContactTopic[]], {
    error: 'Please pick a topic.',
  }),
  message: z
    .string()
    .trim()
    .min(10, 'Please write a little more, so we can help.')
    .max(CONTACT_MESSAGE_MAX, `Please keep it under ${CONTACT_MESSAGE_MAX} characters.`),
});

export type ContactInput = z.infer<typeof contactInput>;
