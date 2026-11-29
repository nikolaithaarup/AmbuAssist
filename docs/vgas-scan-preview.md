# VGAS scan prototype — review before deployment

The production web build exposes an explicitly labelled de-identified test-only scanner. Scanned values cannot trigger the clinical assessment; leaving test mode clears the sample. Local development requires EXPO_PUBLIC_VGAS_SCAN_PREVIEW=1. Native applications still use manual input.

## Local preview

- Run npm ci.
- Set EXPO_PUBLIC_VGAS_SCAN_PREVIEW=1 in the build environment and run npm run web:export (PowerShell: set $env:EXPO_PUBLIC_VGAS_SCAN_PREVIEW = "1" first).
- For expo start --web, run node scripts/prepareVgasOcr.mjs first and set the same environment flag.
- OCR uses pinned browser packages copied into public/vgas-ocr at build time; no patient image is sent to an OCR service. Do not commit generated OCR assets or patient images.
- Use only de-identified test photographs. The feature retains source images only in browser memory for review. Offline availability of the large OCR assets is not yet verified.

## Implemented

Camera/file input, local Tesseract worker, image scaling, label/value/unit tile geometry, multiple photos, duplicate and conflict handling, editable candidates, individually checked readings, confirmation before import, explicit bounds such as >38.5 retained without numeric coercion, manual fallback, unified CRP input, and a first-pass suppression of misleading venous oxygenation and nonspecific pattern labels in the combined workspace.

The parser is intentionally conservative. It may omit singleton tiles, distorted layouts, split units, low-quality labels or ambiguous numbers. OCR confidence does not establish clinical accuracy. Human verification remains mandatory. A bound is not included in numeric calculations; the assessment explicitly reports that it is incomplete.

## Required before clinical release

1. Run full typecheck, Jest and web export, including the opt-in preview build. Verify generated assets and browser worker paths.
2. Validate on installed iOS PWA, Safari, Android Chrome and desktop; test permissions, cancellation, HEIC and glare, rotated and partial tiles, memory/worker cleanup, and offline cache. Native capture is a separate implementation.
3. Build a de-identified analyser photo corpus with independently verified ground truth; measure field-level exact match, incorrect field association, false positives, missing units, inequality/minus/decimal errors and rejection rates. Include the known 16-tile layout, overlapping screenshots and conflicting values. Do not upload real patient identifiers.
4. Implement guided crop/rotation, improve OCR geometry and source provenance per candidate, and validate patient/sample matching workflow.
5. Clinically review all interpretation rules, reference intervals and wording with local governance; in particular DKA/HHS, mixed acid-base disturbances, compensation, glucose-corrected sodium and osmolality, potassium and CRP. The existing clinical engine is not clinically validated; do not enable a new diagnostic engine without review. Reference: 2024 international hyperglycaemic crises consensus, https://doi.org/10.2337/dci24-0032.
6. Assess intended purpose, privacy, security, and applicable medical-device regulatory requirements before release. No clinical use of scanned values until approvals and validation are completed.

## Manual test fixture (transcribed, not OCR performance evidence)

pH 7.130; pCO2 2.98 kPa; pO2 8.39 kPa; HCO3 7.4 mmol/L; BE -19.9 mmol/L; sO2 84.4%; Na 125; K 4.5; Ca 1.28; Cl 105; glucose >38.5; lactate 0.92; urea 8.5 (all mmol/L); creatinine 47 µmol/L; Hct 48%; Hgb 10.2 mmol/L. CRP not supplied. The actual images are not committed.
