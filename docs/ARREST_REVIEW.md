# Hjertestop and Watch review candidate

**Release hold.** Clinical owner and controller sign-off are outstanding. Use synthetic exercises only. The repository does not establish approval for new retention, handover duration, supported hardware or clinical alarms.

## Decisions before rollout

- [ ] **Controller and clinical owner** must decide whether loss of all in-app events after a crash, forced reload, page exit, process termination or identity change is acceptable. The review build uses process memory only. Explicitly approve or revise the proposed 15-minute handover limit and document an independent fallback for timers and the official record.
- [ ] **Controller and security owner** must decide how to handle global historical data and previous versions. This build never reads, reassigns or deletes old patient or exercise logs. The five old keys are `ambuassist.cardiac-resus.active.v1`, `ambuassist.cardiac-resus.latest.v1`, `ambuassist.watch.last-simulation.v1`, `ambuassist.watch.demo.v2` and its `.previous` suffix. Older clients, same-origin code, OS snapshots and backups may retain access. Agree preservation, access, retention, remediation and any required incident response separately. Review historical relay data and provider logs without retrieving real records for tests.
- [ ] **Clinical lead** must verify timing, reset semantics, duplicate suppression, correction, pause/reopen and handover against the approved local instruction, device configuration and team workflow. Do not update during an arrest. Ensure records are entered in the approved system before closing, switching identity or replacing an old client.
- [ ] **Device lead** must record device model, OS, app build, power settings, observer, synthetic scenario, expected vs actual observations and sign-off for each target below.

If durable recovery is necessary, keep release blocked. A separately approved design would need authenticated ownership across launches, minimal encrypted storage and protected keys, transactional revision checks across writers, explicit recovery and expiry, backup exclusions, deletion controls and tests for interruption before and after each commit. There is no hidden persistence switch in this candidate.

## Implemented boundaries

Only structured events, timestamps, categories and fixed correction labels are accepted. Clinical data stays in the owning JS runtime. A Web Lock allows one live recorder per supported browser origin and storage partition. The lock carries no record, account or timestamp. Other profiles, separate installed partitions and native processes cannot coordinate through that lock. Failed or missing lock support blocks a new web session and directs the user to the approved fallback.

Start and resume validate the exact state before and after lock acquisition. Event updates, finish and clear require the owning generation, session and revision, with an immutable append-only history. Completion replaces the active log with a temporary summary in one synchronous transition. No step acknowledges persistence. Starting a new session removes previous in-memory summaries. Resume preserves the same onset and anchors including time since completion. Going back within the app leaves the session running. Update checks also defer while opening or handing over. Browser exit warnings are best effort.

Summary expiry checks wall and monotonic deadlines, including on foreground, and denies a stale resume. Background suspension can delay memory reclamation. Account changes remove access and reset the navigation tree. A device left open under one identity remains a shared-device risk.

Watch simulation is a separate, public, local-only workflow. Imports cannot become live sessions. See [Watch scope](../watchOS/README.md). Camera frames and optional photo decoding are local. Device photo libraries and clipboard history remain outside the app's control. The historical relay responds with 404 even if the old flag is set.

## Source and verification

[ERC Adult Advanced Life Support, 2025, algorithm and anticipatory defibrillator charging](https://www.erc.edu/media/vedoa2ga/gl2025-05-als-e.pdf) is a reference for adult two-minute cycles, a three-to-five-minute repeat adrenaline interval during ALS and the conditions for trained teams considering anticipatory charging. The existing app's 240-second reminder, 15-second warning, reset grace and 800 ms double-tap filter are implementation choices. The warning announces cycle end without directing charging. No drug doses, treatment decisions, paediatric protocol or local approval are derived from this comparison. Regional revision, effective date and independent clinical acceptance remain unverified.

[Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/LockManager/request), [clock behavior during OS sleep](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now) and [exit prompts](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event) constrain the web implementation. Timing uses onset plus a monotonic delta. Divergence over two seconds, timer reversal or an unavailable monotonic source latches a warning and disables cues. The two seconds are a software discrepancy detector, with no established clinical tolerance. Check all times independently when flagged.

| Synthetic verification | Expected result |
| --- | --- |
| `src/services/cardiacResusStorage.test.ts` | Owner changes, competing opens, failed lock or update, stale completion and stale clear cannot overwrite another session. Exercise import stays separate. Clock jumps latch uncertainty. Corrections, timestamps, rhythms and timer offsets survive return and resume. |
| `src/domain/cardiac-resus/session.test.ts` | Cycle boundaries 104/105/119/120 seconds, reset grace 15/16 seconds, reminder and correction vectors remain stable. |
| `scripts/testArrestBrowser.mjs`, called by `scripts/testBrowserAudit.mjs` | Real two-tab exclusion, duplicate tap, in-app return, correction, failed resume while another tab owns the lock, optical-code format isolation, untouched synthetic old keys, and no cold recovery. |
| Watch tests and browser QR screenshots | Simulated setup and active views, undo, suspended screen, ROSC and re-arrest, timed expiry, multi-page decoding, and explicitly marked test-only PPJ text. |
| `src/server/watchSessionPrivacy.test.ts` | Retired relay does not inspect request bodies or contact a remote service. |

## Physical acceptance outstanding

- [ ] **Duo / supported phones** — portrait and landscape with system area on either side, larger text, keyboard and gloves. Verify adjustments, back/return, loss warning, offline interruption, tab closure and session reset after account switch. Compare timestamps against an independent clock through screen lock, sleep and clock changes.
- [ ] **Apple Watch** — actual watchOS web viewer, rectangular viewport and system chrome, gesture audio, mute, low power, sleep/wake, force close, 60-minute exercise cutoff and multi-page QR transfer to a synthetic phone session. Record missed alerts and data loss.
- [ ] **Garmin** — identify the exact Connect IQ build separately. Verify actual supported models, native timer and event behavior, suspend/resume, hardware buttons, round-screen fit and synthetic QR interoperability. A round browser viewport provides no evidence of native Garmin behavior.
