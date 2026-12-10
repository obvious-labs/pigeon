/**
 * TEMPORARY diagnostic (todo_A5kNVApy): echoes the zone-related headers the
 * deployed runtime actually receives, so a checker can see whether Vercel
 * sends `x-vercel-ip-timezone` for this client and what the function's own
 * runtime zone is. Returns no secrets and reads nothing; the route is
 * removed from the branch before merge.
 */
import { runtimeTimeZone } from '@/core/shared/dates';

export async function GET(request: Request): Promise<Response> {
  return Response.json(
    {
      xVercelIpTimezone: request.headers.get('x-vercel-ip-timezone'),
      xVercelIpCity: request.headers.get('x-vercel-ip-city'),
      xVercelIpCountry: request.headers.get('x-vercel-ip-country'),
      serverRuntimeZone: runtimeTimeZone(),
      serverUtcNow: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
