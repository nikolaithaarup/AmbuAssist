# AmbuAssist miniature web interface
No native app is needed. Open /watch on the deployed PWA origin. On Apple Watch, send the URL to yourself via Messages or Mail and open it from the watch. This is an experimental system web view, not an installed PWA. JavaScript, background refresh and link opening need real-device verification.

## Local demo
Tap Start demo. The timers and all five actions work locally on synthetic data, without credentials or backend. This is not connected to the phone. The standalone page uses plain HTML, CSS and JavaScript rather than Expo. All timer calculations derive from timestamps; no timer interval is used as a clock. 
## Connected simulation (protected preview only)
1. Use a separate disposable Firebase project with Firestore enabled. Configure a restricted server service account via WATCH_FIREBASE_SERVICE_ACCOUNT_JSON, and TTL for watchSimulationRooms.expiresAt. Do not change existing production Firestore rules.
2. Set WATCH_SIMULATION_ENABLED=true and EXPO_PUBLIC_WATCH_SIMULATION_ENABLED=true in a protected preview only. The API refuses production. Test devices must be authorized to access the preview.
3. Start a synthetic cardiac arrest session in the preview PWA, tap Forbind Apple Watch, then Del urlink. Send the link to yourself using Messages/Mail. Open that link on the watch. Its session capability is in the URL fragment (not sent as part of HTTP URL); keep it private.
4. Keep the phone PWA open and online. The watch confirms Gemt på telefon only after durable phone persistence. If the phone is stale or unavailable, the UI indicates it and prevents new actions. Confirm any uncertain events manually against the phone. No background or offline sync.
5. Close the session or disconnect the watch after the test. Never use real patient data. No production activation, clinical validation, security/retention review or physical device test has been completed.

No native watchOS or iOS target is required; the old SwiftUI prototype is removed.
