# Watch web demo
Open the public /watch page from a Messages link on Apple Watch. No region login is required for the isolated page. The main PWA remains authenticated. WatchOS owns the address bar; the page cannot remove it. Larger controls and watch viewport adaptation opt-out improve legibility, but physical testing remains necessary.

Start demo, register simulated events, then Afslut · vis QR. Data is stored on the watch using localStorage where available. No network calls for events, no patient data, no live relay. The page itself requires an initial network load. WebKit may discard local storage or close the page; this is not a reliable clinical recorder.

On the authenticated phone PWA open Hjertestop → Scan QR fra ur · demo. Open camera, scan the QR, and scan further pages if needed. Camera access may depend on PWA navigation and OS permissions; use Take photo or paste text as fallback. Review before saving. The completed simulation is stored separately from real/active sessions; the last saved watch demo can be opened in the importer. No clinical records are altered. QR codes contain plaintext session start and compact relative timestamps, event types and page metadata, not names, location or patient IDs. Never encode real patient data. Multi-page input is validated and deduplicated; QR is not a signature. Physical camera and watch browser validation, privacy/security and clinical review remain required before any clinical use.

Vendor sources: qrcode-generator (MIT), jsQR (Apache-2.0); license files included. The previous relay remains disabled in production and is not used by this UI.

## Simulation alarms
Foreground-only cues at 105s and 120s of each HLR cycle, and once at 240s after a logged adrenaline event. Visual cue remains based on timestamp. Sounds are enabled by the Start/Fortsæt gesture if Web Audio is available; the Alarmer section has toggles and a Test alarm button. Vibration is feature-detected and disabled where unavailable. Actual output, volume, silent mode, sleep and background behavior need physical testing. No stale audio is replayed after a suspended page, and alarms stop when hidden or ended. No clinical alarm guarantee.

## Quick registration
Start/Fortsæt uses the standard AmbuAssist labels. All six action buttons record immediately; VF and pVT are explicit choices on the main screen. The most recent entry can be undone for two seconds, including restoration of the derived timers. The same action is guarded against accidental double taps within 800 ms. Undo expires on page hide, session finish or a newer registration. A small test-version notice remains and imports stay isolated from clinical records. Finishing and deleting still require confirmation.
