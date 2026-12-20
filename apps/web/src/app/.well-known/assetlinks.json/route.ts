/**
 * Lets https://dopotluck.com/e/<token> open the Android app when it's installed.
 * Needs ANDROID_CERT_SHA256: the app signing key fingerprint (Play Console → App integrity),
 * several allowed, comma-separated.
 */
export function GET() {
  const fingerprints = process.env.ANDROID_CERT_SHA256?.split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  if (!fingerprints?.length) return new Response('Not configured', { status: 404 });
  return Response.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.dopotluck.potluck',
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
}
