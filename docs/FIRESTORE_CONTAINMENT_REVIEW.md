# Interim Firestore client policy

This is the canonical source reconciliation for the owner-reviewed interim
client policy. The configured `firestore.rules` preserves the previously
reviewed rule bytes exactly, including their historical review comments.
No production deployment, clinical data change, authentication migration or
permission/credential update is included in this repository change.

The interim policy derives its exact operation and path scope from the current client
SDK call sites. It grants no client writes, regardless of account or claims.
Server Admin SDK calls remain governed separately by IAM. The application does
not sign into Firebase; its Portal session cookie is not available in Firestore
rules. No new authentication requirement is imposed by this policy.

| Existing read | Proposal |
| --- | --- |
| `getReference(key)` in assessment/destination/support/weight screens | Direct get of 17 fixed reference IDs only; no collection list. |
| `getHospitalPhoneNumbersByCode(code)` | Existing hospital-code query continues without restricting code values or requiring unverified fields. Direct get, descendants, and other collections denied. |
| `getSupportNumbers()` | List exact collection, including inactive records required to suppress old bundled entries. Direct get and descendants denied. |
| `loadVisitationData()` | Exact regionh pointer get and exact versions/{version}/areas list, all versions to preserve existing string-coerced pointer and fallback. No version metadata, other region, direct area get or descendants. Authenticated Portal published snapshot still takes precedence on web. |
| Server simulation bridge, seed tools, static catalogue | No client access added. Existing Admin SDK behavior unchanged. |

## Important limitations and follow-up

The current client query shape does not allow safely constraining a full list
to selected fields; Firestore rules evaluate full documents. Hospital and
support collections and exact legacy area lists remain accessible as complete
documents. All versions' area lists in that legacy region shape remain in scope,
not only today's active version. A narrow point-read/known-code/schema policy
would be possible after metadata and client compatibility review, but this
interim proposal deliberately avoids assumptions that could suppress valid
clinical updates. These allowed paths are *not* asserted safe for public access,
or approved as public datasets. This is only an operation/path reduction.

Before any further production policy change:

1. Maintain the approved interim scope until the data owner authorizes a
   reviewed narrower policy. Verify metadata/classification of the real collection
   and legacy version lifecycle, without sampling private record contents.
2. On current mobile and signed-in PWA, verify fresh remote references,
   hospital contacts, support contacts, the Portal-published visitation and
   legacy remote fallback; also confirm cached and bundled fallbacks remain
   valid and clinically current. Do not seed, edit or read private real records
   in tests. No guessed clinical values or changes to receiving destinations.
3. Review any non-public dataset with its owner; prioritize authenticated
   transport or segregated approved-public documents. A Portal UI gate alone
   is not a Firestore authorization mechanism. After classification, restrict
   active version and hospital query/field scope if appropriate, with tested
   migration and approved clinical freshness.
4. Save the exact active rule metadata and a bounded rollback plan, approve the
   actual target file separately, and verify post-release rule metadata and
   permitted app flows. No automatic deploy command is included.

## Evidence

CI runs the emulator-only synthetic harness against the actual rules file
configured by `firebase.json`. This is a local demo-project test, never a deployment. It refuses non-loopback hosts and fixes a demo project ID.
Guest, ordinary authenticated user and admin claim caller cases verify all 17
reference IDs, existing queries (including synthetic alternative code and
extra legacy fields), exact lists and legacy version variations; other paths,
collection groups, arbitrary references and all creates/updates/deletes deny.
The Admin SDK fixture succeeds independently. Existing application tests plus
an explicit permission-denied regression verify the existing fallbacks. No
client/server runtime changes or live records are involved.
