# AmbuAssist – privacy hardening / review build

**Scope:** source-level remediation for the pre-approval review. This is not a declaration of regional approval, clinical validation, absence of all historical data, or legal/regulatory classification. Use synthetic data for demonstrations and testing.

## Default behavior

| Area | Behavior in review candidate |
| --- | --- |
| Cardiac arrest | Structured events and clocks in process RAM only. Free text is removed from the clinical interface. Active sessions can be revisited while the same application document and identity remain. Hard reload, close, process termination, sign-out or detected identity change removes access; no crash/reload recovery. |
| Handover | A completed phone or imported exercise summary is temporarily accessible in the same process, expires after 15 minutes, can be explicitly erased, and is cleared by new clinical sessions and identity change. Re-arrest can resume a still-available phone summary. No journal integration. |
| Watch web exercise | No previous session loaded, written or archived. Old keys removed without reading. Structured events in device RAM; the same-document session survives ordinary visibility changes, not page navigation/reload. Completed training QR is available at most 15 minutes, until new exercise or deletion. Direct PPJ export removed; camera import on the phone uses live scanning only, not gallery upload or typed raw QR. The QR itself is readable, not cryptographic or a journal interface; only synthetic exercises are permitted. Separate native Watch/Garmin code and devices are out of scope. |
| Remote watch bridge | Legacy server endpoint returns 404 before processing a request body even if old environment variables are set. No running client mirror. Existing Firestore rooms, if any, must be reviewed separately by the controller; no production records were inspected or deleted in this work. |
| Visitation | Manual street/municipality/house number lookup and manual hospital selection remain available. No automatic location acquisition; GPS flow disabled unless explicitly enabled in code/build configuration and server environment. Web geolocation also denied by Permissions-Policy. Re-enable only after regional approval and review of provider and platform processing. No rounding of coordinates that could silently affect geographic accuracy. |
| VGAS / CRP | Manual input and existing calculation remain. Camera OCR and PPJ test QR disabled on production/general review build; isolated scanner test branch/local build may be enabled for synthetic-only validation. No real photos should be used. Former transcribed fixture replaced with synthetic values in current source. |
| Telemetry | Usage requests disabled by default; separate opt-in remains for a future approved configuration. Portal authentication remains, and nonclinical preferences, reference caches and offline access metadata may persist. |
| Keyboard | Shared inputs disable autocomplete, spelling correction and autofill hints. Device/OS screenshot, prediction, process snapshots and other platform behavior cannot be guaranteed by application source. |

## Storage migration

The app deletes the five legacy session keys listed in `src/services/cardiacResusStorage.ts` without reading or transferring their values. Watch also deletes its two direct localStorage keys. Other preferences and reference caches are left untouched. If legacy cleanup fails, the new clinical session cannot be started and the UI offers a retry. Same-origin changes to legacy keys trigger cleanup again, but an old tab or isolated browser/installed PWA/native storage partition may run older code; there is no remote deletion guarantee.

**Rollout prerequisite:** do not apply the update during active resuscitation or before necessary clinical information has been entered into approved records. Coordinate with regional governance, close old sessions/tabs, update each supported installation and verify legacy deletion locally with synthetic fixtures. An older client can still recreate legacy data until updated. Do not copy real records into test fixtures or logs, and do not rewrite repository history or delete live backend data without an approved incident/data retention process.

## Required external decisions

- Regional clinical assessment, intended-purpose and applicable medical-device classification; validated visitation sources for both regions and an agreed clinical content owner.
- Approved deployment scope, supported hardware and native builds; real-device safety verification of timer continuity (watch sleep/wake, app suspension, full restart, lost session, re-arrest), independent calculation validation, and practical fallback.
- Account/device access and offline authorization policy: current legacy native BAM format-only access and 30-day offline cache are not equivalent to server-verified identity. Account changes are detected on authentication refresh and same-origin local logout; an unlocked device/same signed-in identity is not a separate user.
- Hosting, proxy/server logs, backups, data processor arrangements, Firestore production rules and actual historical watch-room retention. Disable/delete old preview resources after appropriate review, not by inspecting real patient records.
- Any future camera, journal QR, GPS or telemetry capability must be separately reviewed and approved. Do not use the test-only QR in a live record.
- Dependency audit findings must be assessed by reachability and platform. Framework upgrades that break the existing Expo/Metro toolchain need a dedicated compatibility/clinical regression cycle. No forced major framework upgrade.

## Regression acceptance

Run the lockfile installation, TypeScript check, entire Jest suite and production-style web export. With synthetic fixtures only, prove legacy deletion, no clinical storage writes, reload loss, account-change isolation, summary expiry/explicit deletion, watch QR without PPJ export, disabled GPS without permissions or POST, and no default usage requests. Inspect the built site and route behavior in a real browser. Physical devices, production logs, previously deployed clients, and independent clinical validation remain distinct verification activities.
