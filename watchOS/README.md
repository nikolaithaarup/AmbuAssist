# Watch web demo
Open the public /watch page from a Messages link on Apple Watch. No region login is required for the isolated page. The main PWA remains authenticated. WatchOS owns the address bar; the page cannot remove it. Larger controls and watch viewport adaptation opt-out improve legibility, but physical testing remains necessary.

Start demo, register simulated events, then Afslut · vis QR. Data is stored on the watch using localStorage where available. No network calls for events, no patient data, no live relay. The page itself requires an initial network load. WebKit may discard local storage or close the page; this is not a reliable clinical recorder.

On the authenticated phone PWA open Hjertestop → Scan QR fra ur · demo. Open camera, scan the QR, and scan further pages if needed. Camera access may depend on PWA navigation and OS permissions; use Take photo or paste text as fallback. Review before saving. The completed simulation is stored separately from real/active sessions; the last saved watch demo can be opened in the importer. No clinical records are altered. QR codes contain plaintext session start and compact relative timestamps, event types and page metadata, not names, location or patient IDs. Never encode real patient data. Multi-page input is validated and deduplicated; QR is not a signature. Physical camera and watch browser validation, privacy/security and clinical review remain required before any clinical use.

Vendor sources: qrcode-generator (MIT), jsQR (Apache-2.0); license files included. The previous relay remains disabled in production and is not used by this UI.

## Simulation alarms
Foreground-only cues at 105s and 120s of each HLR cycle, and once at 240s after a logged adrenaline event. Visual cue remains based on timestamp. Sounds are enabled by the Start/Fortsæt gesture if Web Audio is available; the Alarmer section has toggles and a Test alarm button. Vibration is feature-detected and disabled where unavailable. Actual output, volume, silent mode, sleep and background behavior need physical testing. No stale audio is replayed after a suspended page, and alarms stop when hidden or ended. No clinical alarm guarantee.

## Quick registration
Start/Fortsæt uses the standard AmbuAssist labels. All six action buttons record immediately; VF and pVT are explicit choices on the main screen. The most recent entry can be undone for two seconds, including restoration of the derived timers. The same action is guarded against accidental double taps within 800 ms. Undo expires on page hide, session finish or a newer registration. A small test-version notice remains and imports stay isolated from clinical records. Finishing and deleting still require confirmation.

## Compact watch view and access
Yellow HLR timer and blue adrenaline timer, no visible text labels (accessible names retained); total time below main actions. Blue adrenaline, purple amiodarone, yellow VF/pVT buttons. All event buttons remain direct tap and undo. The phone Hjertestop menu exposes Brug Apple Watch (share/copy permanent URL) and Scan QR-kode (opens scanner; photo/text fallbacks). watchOS has no supported web API to remotely open its web viewer. Send the static link to yourself once in Messages and reuse it. If camera permissions are blocked by the SPA entry document, reopen the dedicated cardiac route before requesting the camera. All test data remains separate.

## PWA summary integration
After scanning all pages and reviewing, Gem og vis oversigt opens the normal Hjertestopoversigt route in watch-test mode. The latest imported watch session is available from the scanner. It is separately persisted, marked as a test, and cannot resume into or overwrite a clinical session. No cloud data or live synchronisation. The watch action rows are VF/adrenaline, pVT/amiodarone, no shock/new cycle, then finish and a total-time footer with alarm settings.

Start is primary on launch unless an active session exists; a previous completed QR is accessible separately and archived when starting anew. New VF/pVT/no-shock events restart HLR automatically and undo restores prior anchor. AAW2 supports new uppercase reset events; AAW1 historical logs are still accepted without retroactively changing timer semantics. Phone shock dialog also supports explicit no-shock.

Audio: direct user-gesture HTML audio playback, generated WAV assets and Web Audio fallback. Failed/stalled playback reports an error; unsupported/rejected vibration is hidden. Coincident cues prioritize adrenaline audio and preserve visual statuses. Actual watch speaker and sleep behavior remain unverified. Concise exercise markings and separate test storage remain.

Rhythm registration grace: within 0–15 whole seconds (inclusive) of the current HLR cycle start, VF/pVT/no-shock is still logged at the actual tap time but does not reset the cycle. After 15 seconds it resets normally. Manual Ny cyklus always resets. QR retains the existing lowercase non-reset and uppercase reset distinction; historical records are not reinterpreted.

Prominent alarm audio: original synthetic tones, longer bursts, midrange frequencies and harmonics, peak-normalized to 94% digital full scale with short fades. Rhythm due uses three high bursts; adrenaline uses four alternating pitches. Hardware volume remains controlled by watchOS; audibility and background playback are not guaranteed. No timer changes.

## Session lifecycle
The standalone exercise recorder ends an unfinished session at 60 minutes from its original start, not the last tap. While the page is suspended no timers or audio run; expiry is reconciled on load, visibility, pageshow, focus and before recording. Completed events remain available under Seneste QR; legacy events later than the limit are retained without invalidating their timestamps. Manual Afslut offers Vis QR or Gem og afslut (return to start), with confirmation; unfinished sessions can also be ended directly from the start screen. The web viewer itself is closed with the OS close control. Automatic expiry is a local training-session limit, not a clinical termination decision.
