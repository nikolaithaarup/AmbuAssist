# AmbuAssist web runtime and security notes

## Build and hosting contract

Expo Router uses static web output. Its canonical origin is configured with
`EXPO_PUBLIC_APP_ORIGIN` and defaults to
`https://ambuassist.synapsestudio.dk`. Run `npm run web:export` to build
`dist/`. Configure the host to serve generated route files/directories for deep URLs.
The deployment should use HTTPS, immutable caching for fingerprinted assets, and
no-cache/revalidation for HTML. No deployment or DNS change is included here.

Recommended hosting is a static host/CDN that supports clean Expo Router paths,
custom response headers, preview deployments, and atomic rollback. Vercel or
Cloudflare Pages are suitable. Firebase Hosting can also serve the static files. Prefer the platform already operated by SynapseStudio.

## Public build-time configuration

The build accepts these optional public variables.

- `EXPO_PUBLIC_FIREBASE_API_KEY`
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID`
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_FIREBASE_APP_ID`
- `EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID`
- `EXPO_PUBLIC_APP_ORIGIN`
- `EXPO_PUBLIC_PORTAL_SESSION_URL`
- `EXPO_PUBLIC_PORTAL_LOGIN_URL`
- `EXPO_PUBLIC_PORTAL_USAGE_URL`
- `EXPO_PUBLIC_USAGE_TELEMETRY_APPROVED` (defaults to off)
- `EXPO_PUBLIC_PORTAL_VISITATION_URL`

Expo embeds public variables in the browser bundle. The Firebase client
defaults identify the project. Keep service accounts, Firebase Admin credentials,
private geocoder keys, session secrets and access tokens server-side.

`EXPO_PUBLIC_APP_ORIGIN` must be an HTTPS origin without a path, query,
credentials, or fragment. HTTP is accepted only for loopback local development.

## Location, lookup and logs

Web visitation currently uses manual entry. A GPS tap first sends a same-origin
GET to `/api/destination-geocode` without coordinates. The [server access
check](../src/server/geocodeAccess.ts) has no verifiable Portal grant on this
origin, so GET reports disabled and POST cannot reach the provider. The app
skips location permission and position requests on denial. A valid origin,
offline marker or provider credential cannot enable lookup.

Before enabling web GPS, require a server-verifiable, revocable grant scoped
to geocoding and a shared rate limit across instances. The existing limit of
ten attempts per subject per minute is in-memory per instance only. Review
retention and redaction with the host and provider. Use intercepted synthetic
requests for acceptance, including denial before requesting a fix.

The gated [API](../api/destination-geocode.ts) accepts only latitude and
longitude in a same-origin JSON POST, returns no-store responses and logs
provider failure category and HTTP status only. The [DAR adapter](../src/server/destinationGeocoder.ts)
would exchange server-only `DATAFORDELER_CLIENT_ID` and
`DATAFORDELER_CLIENT_SECRET` for a short-lived access token. It sends a
projected search polygon (EPSG:25832) to Datafordeler, then queries selected
address point IDs. Up to five distinct candidates within 100 metres can be
returned for confirmation. A capped search cannot prove a municipal boundary.
Do not log coordinates, addresses, tokens, bodies or provider error text.
Application logging controls do not establish hosting or provider practices.

Native visitation uses the platform geocoder on request. OS services may
process the position outside the app. A separate optional position request
calculates distances to crew offers locally. Opening a map passes the selected
venue to the map service. The app keeps no location history. Address choices
can remain in a mounted form until changed or unmounted.

## Storage and privacy

Preferences, favourites, medication settings, reference data and visitation
tables can remain on the device. Native profiles also store a local BAM ID.
The [arrest store](../src/services/cardiacResusStorage.ts) holds new events
in the owning runtime. Completed handovers and separate Watch imports have
a 15-minute access window. Reload, process loss, sign-out or owner change can
discard this data. Older releases may have left device-global logs on disk.
This candidate neither reads nor removes them. See [retention decisions](ARREST_REVIEW.md)
before any migration. No clinical session synchronization is enabled.

Feedback opens the user's mail client. Exclude patient information, clinical
logs, identifiable images and addresses from feedback, URLs and telemetry.

## Browser bundle controls still required before production

- The configured Firestore rules reflect the reviewed interim client path
  policy. Complete data classification and authenticated transport before any
  further access changes. See [Firestore client policy](FIRESTORE_CONTAINMENT_REVIEW.md).
  [Operational contacts](OPERATIONAL_SAFETY.md) require a fresh server read.
  A cached or bundled contact alone cannot establish that it is active.
- Decide whether Firebase App Check is required and configure its web provider.
- Review and harden the checked-in CSP and security headers for production.
- Ensure source maps and error telemetry cannot disclose clinical inputs,
  identity data, coordinates, or configuration beyond public identifiers.
- Perform dependency/SBOM and license scanning in CI.

## PWA and offline status

The [service worker](../public/sw.js) activates immediately. It uses a
cache-first policy for same-origin GET requests under `/_expo/static/` and
`/assets/`. The filter checks path prefixes only. Keep these paths restricted
to immutable public assets. Do not serve sensitive responses there. The worker
does not cache application HTML, Portal/API requests or navigation routes.

An already open page can continue with loaded assets and local reference
copies during an interruption. A local access marker cannot load the page.
Cold offline navigation remains unsupported. A future offline shell needs
approved provenance and expiry checks, atomic version activation, rollback
and preservation of the active arrest reload guard.

## Usage statistics boundary

Reporting is off unless the web build explicitly sets
`EXPO_PUBLIC_USAGE_TELEMETRY_APPROVED=true`. The [usage client](../src/analytics/usage.ts)
can then send one open marker per document and allow-listed tool identifiers
to Portal. JSON contains no patient inputs, results, searches, addresses or
GPS coordinates. Requests include credentials. Session cookies and transport
metadata can associate activity with a user. Confirm Portal entitlement checks,
aggregation, administrator access and retention before enabling. Verify against
Portal's `docs/AMBUASSIST_USAGE_STATISTICS.md` and the controller's decision.

## Web sign-in and continuity

The web gate checks Portal before granting current online access. Login and
remembered-device recovery may send a validated same-origin return URL,
including its query and fragment, to Portal. Store no clinical information
in URLs. Foreground, reconnect and expiry trigger access checks.

A failed refresh can preserve an open local workspace without current online
entitlement. A local timestamp allows fallback for up to 30 days after
verification when the page loads and Portal is unreachable. The legacy
marker value `1` migrates to a timestamp on first use. Neither form proves
identity. A denial clears local access. Browser storage may also contain a
resume cooldown and a pending or completed sign-out marker. No Portal token
is stored there by this app.

Logout immediately denies access in the current document. Storage events
and BroadcastChannel signal other tabs where supported. Pending server
revocation is retried on reconnect or before explicit sign-in. If storage is
denied, the in-memory barrier cannot survive a reload. Verify revocation on
the server before returning a shared device to service.
