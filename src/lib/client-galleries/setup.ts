import 'server-only';

import { isR2Configured } from '@/lib/r2';

/**
 * Which site settings the studio still needs, by name only (never values).
 *
 * A deployed copy runs in production mode, where photos must live in R2 and
 * sign-ins must be signed with a real secret. Without these the studio would
 * crash part-way through signing in; instead the sign-in page lists what is
 * missing.
 */
export function missingSetup(): string[] {
  const missing: string[] = [];

  if (!process.env.ADMIN_KEY && !process.env.ADMIN_PASSWORD) {
    missing.push('ADMIN_KEY: the admin key photographers enter to sign in');
  }

  if (process.env.NODE_ENV === 'production') {
    if (!isR2Configured()) {
      missing.push(
        'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET: photo storage',
      );
    }
    if (!process.env.GALLERY_SECRET && !process.env.R2_SECRET_ACCESS_KEY) {
      missing.push('GALLERY_SECRET: any long random string, used to sign sign-ins');
    }
  }

  return missing;
}

export function studioReady(): boolean {
  return missingSetup().length === 0;
}
