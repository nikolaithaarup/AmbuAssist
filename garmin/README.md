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

## Workflow
- START starts a training session. UP/DOWN selects actions, START registers. BACK exits; reopening restores an active session with a reminder to check the timers.
- Events: VF/pVT shock, adrenaline, amiodarone, no shock, cycle reset, undo. Same consecutive action within 800 ms is suppressed.
- Sound and vibration settings and test alarm are in the action selector.
- Finish requires confirmation. After completion, START opens the QR export; UP/DOWN or START navigates pages; BACK returns. Choose new session with UP/DOWN. Starting a new session replaces the saved completed session.
- Training session expires at one hour, including after reopening. This is a training safeguard, not clinical session logic.
- QR uses the existing AAW1/AAW2 contract: 10 events per page, version 5-L byte mode, mask 0, 4-module quiet zone. Garmin's newer native ScanCode API is not required. The existing phone scanner must still be tested with real watch pixels.

## Shared web contract
Reference: public/watch-alerts.js and public/watch.js. Cycle 120 s, pre-cue 105 s, adrenaline cue 240 s after administration; uppercase V/P/N and c reset cycle, a resets adrenaline, m records amiodarone. Early V/P/N within first 15 seconds use lowercase without resetting cycle. The node check-contract script guards the web reference behaviour; the native source is a separate port, not generated automatically. The QR reference fixtures are shared with the phone import tests. Future work: generate native constants from a single authoritative configuration and exercise native timing tests in CI.

## Verification status and release gates
QR algorithm was independently transcribed to Python and matched four reference matrices (empty, regular, full page and max capacity); native Monkey C golden checks and phone-import fixture were added but SDK execution and hardware validation are still outstanding. Do not treat this as a production-ready or clinical alarm. Test compilation, memory, button mappings, persistence, clock changes, missed alerts, screen dimming, settings, interruptions, duplicate events, finish/restart, battery and real multi-page QR round trips. The app only emits alerts while running in the foreground and does not replay missed alarms.

Apple and Wear OS continue to share the existing web app. Garmin remains isolated on the development branch.
