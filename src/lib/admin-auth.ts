/**
 * Checks an HTTP Basic Authorization header against ADMIN_USER and
 * ADMIN_PASSWORD. Fails closed: with no credentials configured, nobody is in.
 */
export function isAdmin(authorization: string | null): boolean {
  const expectedUser = process.env.ADMIN_USER;
  const expectedPassword = process.env.ADMIN_PASSWORD;

  if (!expectedUser || !expectedPassword || !authorization?.startsWith('Basic ')) {
    return false;
  }

  const decoded = safeDecode(authorization.slice('Basic '.length));
  const separator = decoded.indexOf(':');

  if (separator === -1) {
    return false;
  }

  // Both compared every time so the response time does not reveal
  // whether it was the username or the password that was wrong.
  const userOk = timingSafeEqual(decoded.slice(0, separator), expectedUser);
  const passwordOk = timingSafeEqual(
    decoded.slice(separator + 1),
    expectedPassword,
  );

  return userOk && passwordOk;
}

function safeDecode(value: string): string {
  try {
    return atob(value);
  } catch {
    return '';
  }
}

/** Compares without leaking length or position through timing. */
function timingSafeEqual(a: string, b: string): boolean {
  let mismatch = a.length === b.length ? 0 : 1;
  const length = Math.max(a.length, b.length);

  for (let index = 0; index < length; index += 1) {
    mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }

  return mismatch === 0;
}
