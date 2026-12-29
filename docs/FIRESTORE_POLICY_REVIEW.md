# Firestore policy review (synthetic only)

The actual deployment target remains the deny-all `firestore.rules` referenced
by `firebase.json`. This review adds a separate **non-deployable-by-default**
compatibility proposal and local-emulator tests. It does not change application
runtime code, credentials, data, production settings or the deployed rules.

## Source inventory

| Access | Client/server | Purpose and proposed scope |
| --- | --- | --- |
| `references/{key}` | Client direct get | Only the 17 keys called by the assessment, destination, support and weight pages; top-level reference schema only; no list. |
| `hospital_numbers` | Client query by hospitalCode | Only queries provably within the nine bundled hospital codes; no direct get or unfiltered collection read. |
| `support_numbers` | Client list | Entire named collection is necessary today because inactive records suppress bundled defaults. No direct get, descendants or writes. |
| `visitation_regions/regionh` | Client get | Published pointer; top-level version/time fields only. |
| `visitation_regions/regionh/versions/{activeVersion}/areas` | Client list | Only the active version's areas (default v1 if field absent); not version metadata, drafts or other regions. Portal's authenticated published snapshot takes precedence in web. |
| Seed tools | Client legacy seed or Admin SDK | Client seed remains denied. Admin SDK/IAM governs explicitly authorized maintenance; no seed runs are part of this proposal. |
| Server simulation bridge | Admin SDK | No client access. Production feature remains disabled by existing handler. |
| Mandskabsfordele | Bundled static catalogue | No Firestore path or data change. |

All client code presently reads using the Firebase Web SDK without Firebase
Authentication; a Portal cookie is not visible to Firestore rules, and the
native app uses the existing legacy local profile. Authentication cannot be
silently required without breaking those reads. Therefore this compatibility
proposal demonstrates the *minimum existing client access shape*, not an
approved data-publication policy. It does not authorize users or admins to write.
The production deploy target stays deny-all. An authenticated backend or a scoped
Firebase custom-token flow is a separate future migration.

## Required acceptance before any rules release

1. Confirm with the authorized data owner the exact live collection/document
   schema and whether every field in these specific datasets may be served to
   unauthenticated direct SDK callers. A Portal UI gate does not protect
   Firebase transport. Firestore returns whole documents, including unused
   fields; query rules are not filters. In particular operational phone entries,
   listable documents and nested reference data require explicit classification.
   Confirm no mixed private, personal or draft information is present.
2. Confirm current hospital code set and active region version/area schema with
   the data owner, including current mobile versions. If any production dataset
   cannot legitimately be public, do not enable this compatibility proposal.
   Prefer authenticated serving, or the pre-existing validated bundled/cache
   behavior only after confirming current clinical freshness and availability.
3. Validate that the Portal published visitation snapshot, current validated
   cache and bundled fallback agree with the approved clinical release;
   confirm active contact changes and source references are not lost. Verify
   the current phone app and signed-in web workflow on separate approved
   test environment without real data. Do not silently downgrade clinical
   freshness; explicitly communicate any limitations.
4. Review the exact rule version with the data owner and obtain separate
   deployment approval. Capture rule metadata/rollback plan and check signed-out
   denial of sensitive collections by synthetic data or metadata only. Never
   read private production records merely to test access; no production writes,
   permission changes, credential or account changes are included here.

## Test

`scripts/testFirestorePolicy.mjs` refuses any non-loopback emulator host and
uses a fixed demo project. CI runs both the checked-in deny-all target and the
compatibility proposal in separate emulator executions. It exercises direct
get/list/query, collection-group and nested paths, active vs draft versions,
unfiltered hospital reads, guest/ordinary user/admin-claim authorization and
denial of creates/updates/deletes including privilege/ownership spoofing.
Admin SDK fixture operations prove that trusted server access uses its own
boundary. All fixtures are invented. The application suite covers both
network errors and explicit permission denial; no calculation, source
mapping, contact, catalogue or clinical data changes are included.
