# AmbuAssist Watch — simulation-only preview

This is an independent watchOS client, not an iOS application. The existing PWA is unchanged unless explicitly enabled in a non-production build. The source may be present on main without activating the feature in production.

## Try the interface without a backend
Install the watch-only app as described in step 3 below. On the watch tap **Prøv lokal demo**. Timers start immediately and all five registration actions can be tried with synthetic data; these events stay in the demo UI and never enter the phone log. No URL, pairing code, or backend is needed. The preview URL is remembered after the first successful paired connection.

## Setup
1. Use a separate disposable Firebase project with Firestore enabled. Create a restricted server service account, set WATCH_FIREBASE_SERVICE_ACCOUNT_JSON only as a server-side secret in a private preview environment, and enable Firestore TTL for watchSimulationRooms.expiresAt. Do not change the existing application's Firestore rules.
2. Set WATCH_SIMULATION_ENABLED=true and EXPO_PUBLIC_WATCH_SIMULATION_ENABLED=true only on a protected/private Vercel preview. The API refuses production regardless of the flag. Preview protection must allow authorized test devices to reach the API; do not disable protection publicly without adding proper server-side authentication/rate limiting.
3. On macOS, create a new Xcode watchOS App project with Watch-only selected, SwiftUI lifecycle, watchOS 10+ deployment target. Replace the generated app source with AmbuAssistWatch/AmbuAssistWatchApp.swift, select your signing team and unique bundle ID, and build to a simulator or paired watch. There is deliberately no iOS target. An Xcode project, signing configuration and App Store distribution are not included.
4. On the preview PWA start a synthetic cardiac arrest session. Select Forbind Apple Watch, enter the preview HTTPS origin and displayed code on the watch. Keep the phone PWA open and online. Only synthetic test sessions.
5. Tap and confirm a performed action. The watch must show Gemt på telefon only after the phone persists the event to its local session. It displays pending or unavailable otherwise. Stød ikke givet records a rhythm-check event with explicit note, not a delivered shock. VF/pVT metadata is retained. Closing the host panel attempts to delete the relay room; stale rooms expire after two hours, with TTL cleanup configured separately.

## Scope and limitations
- The relay is Internet-dependent, foreground polling only, not WatchConnectivity. The watch displays time locally from the last snapshot; stale time is labelled and actions are disabled when connection is stale. The PWA remains the source of truth and works locally without this feature.
- The relay uses a randomly generated 80-bit room capability and a separate 256-bit owner capability. No patient identity, notes, or full session is uploaded. This is not a production security design: add server-side authenticated host creation, throttling, device binding, stronger pairing UX and audited retention before considering release.
- In-flight events near session end, network loss, process termination, phone lock, duplicate physical taps, concurrent phone/watch entries, time skew, retries after app restart, and retention need further testing and hardening. The pending watch command is held in memory only. No background timing/haptics guarantees. No treatment decisions or control.
- This branch is not a clinically validated medical product. Use simulated data only. Before clinical use, complete security/privacy, clinical safety and regulatory review, and physical device validation.
- Run npm run typecheck and npm test -- --runInBand in a clean checkout. Compile with Xcode and test the full preview flow. Neither signing nor the backend has been provisioned by this source change.
