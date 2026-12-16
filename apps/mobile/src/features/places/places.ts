import * as Crypto from 'expo-crypto';
import { getLocales } from 'expo-localization';

/**
 * Google Places API (New): address suggestions while typing.
 * The key is restricted to this app's bundle IDs in Google Cloud; without it
 * the address field is plain text.
 */
const KEY = process.env.EXPO_PUBLIC_GOOGLE_PLACES_KEY;
export const placesEnabled = !!KEY;

export type Suggestion = { placeId: string; main: string; secondary: string };
export type Place = {
  address: string;
  lat: number;
  lng: number;
  city?: string;
  countryCode?: string;
};

export const newSessionToken = () => Crypto.randomUUID();

export async function suggest(input: string, sessionToken: string): Promise<Suggestion[]> {
  if (!KEY || input.trim().length < 3) return [];
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY },
    body: JSON.stringify({
      input,
      sessionToken,
      languageCode: getLocales()[0]?.languageCode ?? 'en',
      regionCode: getLocales()[0]?.regionCode?.toLowerCase(),
    }),
  });
  if (!res.ok) throw new Error(`Address suggestions failed (${res.status})`);
  const json = (await res.json()) as {
    suggestions?: {
      placePrediction?: {
        placeId: string;
        text?: { text: string };
        structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } };
      };
    }[];
  };
  return (json.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({
      placeId: p.placeId,
      main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
      secondary: p.structuredFormat?.secondaryText?.text ?? '',
    }));
}

export async function placeDetails(placeId: string, sessionToken: string): Promise<Place> {
  const res = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${sessionToken}`,
    {
      headers: {
        'X-Goog-Api-Key': KEY ?? '',
        'X-Goog-FieldMask': 'formattedAddress,location,addressComponents',
      },
    },
  );
  if (!res.ok) throw new Error(`Couldn’t load that address (${res.status})`);
  const p = (await res.json()) as {
    formattedAddress: string;
    location: { latitude: number; longitude: number };
    addressComponents?: { longText: string; shortText: string; types: string[] }[];
  };
  const part = (type: string) => p.addressComponents?.find((c) => c.types.includes(type));
  return {
    address: p.formattedAddress,
    lat: p.location.latitude,
    lng: p.location.longitude,
    city: (part('locality') ?? part('postal_town') ?? part('administrative_area_level_2'))
      ?.longText,
    countryCode: part('country')?.shortText,
  };
}
