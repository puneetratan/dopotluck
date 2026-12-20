/**
 * Lets https://dopotluck.com/e/<token> open the iOS app when it's installed.
 * Needs APPLE_TEAM_ID (Apple Developer account → Membership).
 */
export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new Response('Not configured', { status: 404 });
  return Response.json({
    applinks: {
      apps: [],
      details: [{ appIDs: [`${team}.com.dopotluck.potluck`], components: [{ '/': '/e/*' }] }],
    },
  });
}
