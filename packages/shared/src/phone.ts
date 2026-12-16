import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/min';

/** Device region ("US", "IN"…) if we know how to dial it, else undefined. */
export function supportedRegion(region: string | null | undefined): CountryCode | undefined {
  const r = region?.toUpperCase();
  return r && isSupportedCountry(r) ? (r as CountryCode) : undefined;
}

/**
 * Turns what people type or have in their contacts ("(415) 212-7777", "98765 43210",
 * "+44 20 7946 0018") into E.164 ("+14152127777"). Numbers without a country code
 * use the given region. Returns null if it isn't a valid number.
 */
export function toE164(input: string, region?: string | null): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), {
    defaultCountry: supportedRegion(region),
  });
  return parsed?.isValid() ? parsed.number : null;
}

/** "+1" for "US". */
export function callingCode(region: string | null | undefined): string | null {
  const r = supportedRegion(region);
  return r ? `+${getCountryCallingCode(r)}` : null;
}
