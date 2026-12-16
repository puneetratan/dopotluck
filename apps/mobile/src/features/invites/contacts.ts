import { toE164 } from '@dopotluck/shared';
import {
  Contact,
  ContactField,
  ContactsSortOrder,
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-contacts';
import { getLocales } from 'expo-localization';

export type PhoneContact = {
  id: string;
  name: string;
  /** E.164 phone if the contact has a valid one; texts are preferred. */
  phone: string | null;
  email: string | null;
  via: 'sms' | 'email';
  /** What to show under the name. */
  display: string;
};

export type ContactsAccess = 'all' | 'limited' | 'denied' | 'undetermined';

export async function contactsAccess(ask: boolean): Promise<ContactsAccess> {
  const res = ask ? await requestPermissionsAsync() : await getPermissionsAsync();
  if (res.status === 'undetermined') return 'undetermined';
  if (!res.granted) return 'denied';
  return res.accessPrivileges === 'limited' ? 'limited' : 'all';
}

const FIELDS = [ContactField.FULL_NAME, ContactField.PHONES, ContactField.EMAILS] as const;

/** Reads the phone book on the device. Nothing is sent anywhere. */
export async function loadContacts(): Promise<PhoneContact[]> {
  const region = getLocales()[0]?.regionCode ?? null;
  const rows = await Contact.getAllDetails(FIELDS, { sortOrder: ContactsSortOrder.GivenName });
  const out: PhoneContact[] = [];
  for (const c of rows) {
    const name = c.fullName?.trim();
    if (!name) continue;
    const phones = c.phones ?? [];
    // Prefer a number labelled mobile/cell/iPhone, then any valid one.
    const ordered = [
      ...phones.filter((p) => /mobile|cell|iphone/i.test(p.label ?? '')),
      ...phones.filter((p) => !/mobile|cell|iphone/i.test(p.label ?? '')),
    ];
    let phone: string | null = null;
    let phoneDisplay: string | null = null;
    for (const p of ordered) {
      const e164 = p.number ? toE164(p.number, region) : null;
      if (e164) {
        phone = e164;
        phoneDisplay = p.number ?? e164;
        break;
      }
    }
    const email =
      c.emails
        ?.find((e) => e.address?.includes('@'))
        ?.address?.trim()
        .toLowerCase() ?? null;
    if (!phone && !email) continue;
    out.push({
      id: c.id,
      name,
      phone,
      email,
      via: phone ? 'sms' : 'email',
      display: phoneDisplay ?? email!,
    });
  }
  return out;
}

export const presentAccessPicker = () => Contact.presentAccessPicker();
