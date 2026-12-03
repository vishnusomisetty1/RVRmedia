# Client Galleries

Private, password-protected photo galleries for clients, one per event.

- **Photographers:** `/studio` (sign in at `/studio/login`)
  - Create a gallery (title, client, date, password).
  - Drag in photos. Each one is resized in the browser (1200px collage tile,
    2560px full size), re-encoded as JPEG with camera/GPS data stripped, and
    uploaded straight to R2.
  - Pick the cover photo, remove photos, edit details, reset the password,
    delete the gallery.
- **Clients:** `/galleries/<id>`
  - Password screen first. The right password sets an httpOnly cookie for
    that gallery only, valid 30 days.
  - Then a full-bleed cover, a justified collage of every photo, and a
    lightbox with per-photo download.
  - Resetting the password locks out everyone who used the old one.
  - Image URLs return 404 without the cookie, and the pages are `noindex`.

## Photographer sign-in

Go to **`/studio`** (or `/studio/login`) and sign in with a username and
password.

- **Owner login:** the `ADMIN_USER` / `ADMIN_PASSWORD` environment
  variables. It always works, so the studio can't be locked out. Use it the
  first time to create everyone else's accounts.
- **Team accounts:** on **Team** (`/studio/team`), an owner adds each
  photographer with their own username and password, as **Photographer**
  (galleries only) or **Owner** (galleries + team). Owners can reset
  passwords, change roles, and remove people. Everyone can change their own
  password.
- Sessions last 14 days. **Sign out** is in the studio bar at the top.
- Removing someone, or changing their password, signs them out everywhere
  on their next click.
- Passwords are stored only as scrypt hashes, in `studio/accounts.json` in
  the same bucket.
- Each gallery records who created it ("by Vishnu").

`/studio` has its own sign-in, so the older Basic-Auth guard on `/admin` in
`src/proxy.ts` is left as it was and isn't used by this feature.

## Importing from Lightroom

On `/studio`, the **From Lightroom** tab takes a Lightroom shared
album link and a client password, creates the gallery, and copies every
photo into it with a progress bar.

1. In Lightroom: open the album, then **Share & Invite** → set **Link Access**
   to **Anyone can view** → copy the link (`lightroom.adobe.com/shares/…` or
   an `adobe.ly/…` short link).
2. Paste it, set the client password, and click **Create gallery from Lightroom**.
3. Added more photos to the album later? Open the gallery and click
   **Sync new photos**. Only the new ones are copied.

How it works and its limits:

- It reads the same public endpoints the Lightroom web viewer uses. Adobe
  doesn't document these, so if Adobe changes them the import may need
  updating. Photos already copied are unaffected.
- Photos are copied as Lightroom's edited 2048px JPEGs (plus 1280px for the
  collage), with no camera or GPS metadata. Downloads are 2048px, not the
  originals.
- The Lightroom link is kept admin-only. The client page never shows it,
  because anyone holding it could view the album without the password.
- Once imported, the gallery no longer depends on Lightroom. After that you
  can set the Lightroom album back to Invite only.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `ADMIN_USER`, `ADMIN_PASSWORD` | Owner login for `/studio` |
| `GALLERY_SECRET` | Long random string that signs photographer sessions and client access cookies |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2 bucket for the photos |

Without the R2 variables, `npm run dev` stores photos on disk under
`node_modules/.cache/rvr-client-galleries/` so everything can be tried
locally. Production requires R2.

## R2 bucket CORS

Uploads go from the browser directly to R2, so the bucket needs a CORS rule
(R2 → bucket → Settings → CORS policy):

```json
[
  {
    "AllowedOrigins": ["https://rvrmedia.vercel.app", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

## Files

- `src/lib/client-galleries/`: storage (R2 or local), accounts and
  sessions, password hashing, access cookies, Lightroom import, photo serving
- `src/app/studio/`: photographer sign-in, team, gallery screens and server
  actions
- `src/app/galleries/[id]/`: client password gate, collage, image route

Galleries live under the `client-galleries/` prefix in the bucket, separate
from the older `galleries/` layout used by `src/app/g/[token]`.
