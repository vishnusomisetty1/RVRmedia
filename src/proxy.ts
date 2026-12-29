import { NextResponse, type NextRequest } from 'next/server';

import { isAdmin } from '@/lib/admin-auth';

/**
 * HTTP Basic Auth over the /admin area.
 *
 * Deliberately not a hand-rolled session layer — there are no cookies, no
 * tokens and no expiry logic to get wrong. The browser holds the credentials
 * and re-sends them; this only ever compares two strings.
 */
export function proxy(request: NextRequest) {
  // Fail closed: with no credentials configured, the area stays shut rather
  // than falling open.
  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) {
    return new NextResponse('Admin access is not configured.', { status: 503 });
  }

  if (isAdmin(request.headers.get('authorization'))) {
    return NextResponse.next();
  }

  return new NextResponse('Authentication required.', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="RVR Media admin", charset="UTF-8"',
    },
  });
}

export const config = {
  matcher: ['/admin/:path*'],
};
