# Working on AmbuAssist

## Scope and design

- State which surface is affected: installed PWA, native iOS/Android, or watch. Do not change other surfaces as a side effect. For PWA navigation, test the actual menu path on a phone-sized viewport, including the entry that should remain and any duplicate that should disappear.
- Follow [DESIGN.md](DESIGN.md) and [ECOSYSTEM_CORE.md](ECOSYSTEM_CORE.md). Reuse shared components and tokens in `src/ui`; keep Danish and English strings in `src/i18n`. Verify changes at narrow phone widths and preserve keyboard access and readable labels.
- Keep the change focused. Do not combine unrelated PRs, changes from another checkout, data migrations, or platform releases with the task at hand.

## Clinical and data safety

- Visual or navigation changes must not change scoring, dosing, timers, destination rules, or safety gates. For an intentional clinical change, identify the current approved source and its scope, add boundary and regression tests, and call out any review still needed. Passing software tests is not clinical validation.
- For visitation, use the authorized operational guidance for Byen and Regionen. A geocoder can locate an address but its municipality label does not override the operational rules. Do not guess when a required address detail or rule cannot be resolved.
- VGAS photo scanning is test-only. Never have scanned values feed into clinical assessment as a side effect of another change. Preserve manual entry and distinguish scanner recovery tests from accuracy tests on a real device and analyzer.
- Use synthetic or properly de-identified examples in tests. Do not commit patient data, credentials, or non-public source documents.

## Verification and release

- Use Node 22 and `npm ci`. Run `npm test -- --runInBand` and `npm run typecheck`. For PWA changes, use the web export and browser smoke test in [.github/workflows/ci.yml](.github/workflows/ci.yml). Report any checks you could not run, including physical device checks.
- Before a requested deployment, match the exact PRs and commit to the requested fixes. A related PR still in draft is not part of the release. Do not merge or deploy unrelated work.
- Report merged and live separately. For the PWA, confirm that [the production hostname](https://ambuassist.synapsestudio.dk) points to the intended ready deployment and commit. Check the user-facing path when access permits; distinguish that from checks against an exported build. Do not report a native app or watch release based on a PWA deployment.
