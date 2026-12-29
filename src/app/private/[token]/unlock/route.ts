import { NextResponse } from 'next/server';

import { getMeta } from '@/lib/galleries';
import {
  checkPassword,
  unlockCookieName,
  unlockCookieValue,
} from '@/lib/gallery-password';
import { isExpired } from '@/lib/r2';

type Params = { params: Promise<{ token: string }> };

/** Checks the password form, then sends the visitor back to the gallery. */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const meta = await getMeta(token);

  if (!meta || isExpired(meta)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const form = await request.formData().catch(() => null);
  const password = form?.get('password');
  const correct =
    !meta.passwordHash ||
    (typeof password === 'string' &&
      password.length <= 200 &&
      (await checkPassword(password.trim(), meta.passwordHash)));

  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: `/private/${token}${correct ? '' : '?wrong=1'}` },
  });

  if (correct && meta.passwordHash) {
    response.cookies.set(
      unlockCookieName(token),
      unlockCookieValue(token, meta.passwordHash),
      {
        path: `/private/${token}`,
        expires: new Date(meta.expiresAt),
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
    );
  }

  return response;
}
