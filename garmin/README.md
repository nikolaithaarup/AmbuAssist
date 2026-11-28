# AmbuAssist watch prototypes — training only

## Wear OS
Open https://ambuassist.synapsestudio.dk/watch.html?shape=round in a compatible watch browser once the branch is deployed. The round layout is an opt-in CSS class, not a separate implementation. Apple keeps the default URL. The session engine, sounds, storage, and AAW QR exporter are unchanged. Browser background alarms and offline cold launch are not guaranteed.

## Garmin
Open this folder in VS Code with Garmin's Monkey C extension, install the Connect IQ SDK and fenix7x device definition, and generate a local developer signing key. Never commit the key. Build with:
```sh
monkeyc -f monkey.jungle -d fenix7x -o AmbuAssist.prg -y /path/to/developer_key.der
```
Run in the simulator, then sideload the compiled PRG to GARMIN/APPS on a compatible watch. Enduro 2 shares the fenix7x target; confirm current SDK support. UP/DOWN selects an action, START confirms, BACK cancels finish or exits. Reopen to resume a saved active session. Prototype includes local event log and foreground haptics; no QR export, audio, background guarantees, or phone integration yet.

## Shared contract
Web reference: public/watch-alerts.js and public/watch.js. 120-second cycle, 105-second pre-cue, 240-second adrenaline cue; event codes V/P/N/c reset cycle, a resets adrenaline, m records amiodarone. V/P/N recorded within first 15 seconds use lowercase without resetting cycle. Garmin ports this contract; future work should generate constants and shared test vectors from one source and add AAW1/AAW2 QR export.

## Release gates
Not for clinical use. Compile with SDK, test all actions and persistence, clock changes, missed alarms, dim/lock, interruptions, storage failures, duplicate inputs, finish/restart, battery, and QR round trips before release. Do not merge until round layout is tested and the Apple default remains unchanged. Garmin prototype is not validated and must not be represented as a reliable clinical alarm.
