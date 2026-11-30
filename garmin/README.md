# AmbuAssist Connect IQ — training prototype

Native, offline watch app targeting the Garmin fenix7x device family (including Enduro 2). No patient identifiers, account, server, phone connection or network calls are required.

## Build on macOS
1. Install Garmin Connect IQ SDK Manager and the current SDK, download the fenix7x device definition, and install the Monkey C VS Code extension. Add the SDK bin folder to PATH.
2. Generate a developer signing key using the Monkey C extension; store it locally and never commit it.
3. From the AmbuAssist repository root on this branch, run:
```sh
git checkout watch/cross-platform-prototype
export GARMIN_DEVELOPER_KEY="/absolute/path/to/developer_key.der"
node garmin/scripts/check-contract.cjs
bash garmin/build.sh
```
Output: garmin/build/AmbuAssist.prg. For simulator unit tests build with `bash garmin/build.sh -t` and run the test build in the SDK simulator (see SDK version-specific test runner instructions). For a normal device build omit -t. Install the normal PRG on the watch via USB in GARMIN/APPS using an appropriate file-transfer utility if MTP is needed.

## Build on Windows
Open the garmin subfolder in VS Code with the Monkey C extension, select the installed SDK and local developer key, and press F5 (Monkey C). For a device build use Monkey C: Build for Device, select bin as the output folder, and choose Debug while testing.

## Workflow
- The home screen defaults to Start hjertestop, or Fortsæt hjertestop for a saved active session. Alarms are not emitted on the resume screen; explicitly resume and check the timers. A completed session remains accessible through Seneste QR until a new session is started.
- The active screen shows Stød, Medicin, Intet stød, Ny cyklus, Fortryd and Afslut. Stød opens VF/pVT; Medicin opens Adrenalin/Amiodaron; Intet stød opens ASYS/PEA. Opening or cancelling a chooser never records an event. Choosers default to Tilbage for physical-button safety; a selection returns to the active screen. UP/DOWN moves focus; START activates the focused button. Touch works when enabled. Same consecutive event within 800 ms is suppressed.
- Fortryd and Afslut are on the active screen. BACK cancels a chooser or finish confirmation; on the active screen it is consumed to avoid exiting. Alarmer is available only on the home screen. Timers continue during event selection and finish confirmation.
- Sound, vibration, test alarm and optional supported-device flashlight controls are separate from event registration. Flashlight is off by default and requires physical shutoff testing.
- Afslut requires confirmation; default physical-button focus is Annuller. Confirming opens QR generation automatically. UP/DOWN or START changes QR page when ready; BACK returns home and cancels pending rendering. QR itself is not a touch target.
- Training session expires at one hour, including after reopening. This is a training safeguard, not clinical session logic.
- QR uses the existing AAW1/AAW2/AAW3 contract: 10 events per page, version 5-L byte mode, mask 0, 4-module quiet zone. Generation is incremental to avoid watchdog termination. One simulator QR was successfully scanned and imported by the user before the UI redesign; repeat the test with the new layout and multiple pages.

- On the active screen, tap the timer panel or select it with UP/DOWN and press START to show total duration and local 24-hour time for about four seconds. Tap/START again or BACK to dismiss. Alarm cues and event selections restore the normal HLR/ADR display immediately; the session timers keep running throughout.

AAW3 preserves ASYS (S/s) and PEA (E/e) in the phone resumé, while older sessions retain AAW1/AAW2 compatibility. The main phone importer already supports AAW3.

## Shared web contract
Reference: public/watch-alerts.js and public/watch.js. Cycle 120 s, pre-cue 105 s, adrenaline cue 240 s after administration; uppercase V/P/N/S/E and c reset cycle, a resets adrenaline, m records amiodarone. Early V/P/N/S/E within first 15 seconds use lowercase without resetting cycle. The node check-contract script guards the web reference behaviour; the native source is a separate port, not generated automatically. The QR reference fixtures are shared with the phone import tests. Future work: generate native constants from a single authoritative configuration and exercise native timing tests in CI.

## Verification status and release gates
QR algorithm was independently transcribed to Python and matched four reference matrices (empty, regular, full page and max capacity); native Monkey C golden checks and phone-import fixture were added but SDK execution and hardware validation are still outstanding. Do not treat this as a production-ready or clinical alarm. Test compilation, memory, button mappings, persistence, clock changes, missed alerts, screen dimming, settings, interruptions, duplicate events, finish/restart, battery and real multi-page QR round trips. The app only emits alerts while running in the foreground and does not replay missed alarms.

Apple and Wear OS continue to share the existing web app. Garmin remains isolated on the development branch.
