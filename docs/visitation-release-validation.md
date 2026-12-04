# Visitation release validation

This is a safety-oriented engineering gate, not clinical certification. No new
hospital assignments are inferred from addresses. Source PDFs and approved
ledgers are the authority for clinical rules, and the official instructions
always take precedence in practice.

## Release gate (no credentials or network)

```sh
npm run visitation:verify
npm run typecheck
```

The required GitHub test-and-typecheck job also runs the complete test suite,
exports the PWA, and exercises the browser smoke tests. Coverage includes:

- 1,599 Regionen cells, across 41 geographic rows and 39 categories, against the
  actual merged runtime resolver and independently transcribed ledger entries.
- All 1,793 reviewed Byen rules, plus maintainer-reported supplemental streets;
  test range/parity endpoints, explicit ambiguities and all 165 Byen matrix
  cells. The Byen hospital matrix itself still requires a separate independent
  transcription check against the latest source PDF.
- All 29 official municipality codes, split municipality localities,
  boundary conflicts, GPS confirmation, manual recovery, malformed or
  incomplete backend/cache snapshots.
- The exported browser UI for Holte and the two reported Valby streets,
  using synthetic GPS and geocoder responses.

Synthetic fixtures verify code, not that those house numbers exist or that the
provider will return the same payload. The current ledger explicitly holds
11 ambiguous street entries; do not silently infer those districts.

## Full DAR coverage audit (read-only)

Obtain a current effective DAR Husnummer export through the official
[Datafordeler file download](https://datafordeler.dk/dataoversigt/danmarks-adresseregister-dar/dar-fildownload/)
or [DAR GraphQL](https://datafordeler.dk/dataoversigt/danmarks-adresseregister-dar/dar-graphql/).
These services require an appropriately authorized account. Record the source,
extraction timestamp, effective date, and counts per municipality alongside
the export. Normalize the current active access-address records into UTF-8
JSON Lines with one address point per line (not individual apartment units).
Required keys are street, houseNumber (string, including any suffix), postcode,
city (postal town), and municipalityCode (four-digit string). Optional district
and subregion are independent locality evidence, not inferred hospital names.
For example, the following is a synthetic schema example only:

```json
{"street":"Testvej","houseNumber":"12A","postcode":"2840","city":"Holte","municipalityCode":"0230"}
```

Run:

```sh
npm run visitation:audit-dar -- /local/path/dar.jsonl /local/path/coverage.json
```

The runner streams records, indexes existing city rules, and reports
coverage per municipality plus grouped unresolved street/postcode/reason
counts. It does not write or update clinical routing tables. It exits nonzero
for invalid input, missing municipalities, zero coverage or unresolved
addresses. It never outputs house numbers, coordinates or personal
information to the report. Keep full address exports outside Git.

A resolved address is not proof of correct clinical assignment; this pass
measures address resolution. A failed gate is a review queue, not permission
to automatically fill in street names or force a result. Independently
review missing streets and district splits against the latest official
visitation source or seek authoritative clarification.

## Live deployed geocoder smoke tests (opt-in)

Create a small reviewed JSON array of **public test locations** such as
municipal buildings, not patient addresses. For each fixture include:

- label, latitude, longitude (WGS84 access point from the official register)
- street, houseNumber (string), postcode, municipalityCode
- expectedArea ("byen" or "region"), expectedGeography (exact matrix label),
  expectedSkadestue (hospital code)
- darSource, visitationSource (document date/page or approved rule reference),
  reviewedBy (reviewer initials)

Use independently reviewed expectations, not output copied from AmbuAssist.
Start with Holte and Valby, then cover all 29 municipality codes, each split
municipality, city districts and boundary/range exceptions. Keep coordinates
and fixtures for public locations only; do not use patient or incident data.

```sh
npm run visitation:smoke-live -- https://ambuassist.synapsestudio.dk /local/path/reviewed-fixtures.json
```

This calls the deployed same-origin endpoint, verifies that the independently
identified address is among the returned candidates with its correct
municipality code, then checks routing and Skadestue using the local checkout.
It rate-limits requests and fails on HTTP errors or mismatches.
It does not establish that the production UI or downloaded matrix uses the
same commit. Record the deployed SHA and local checkout SHA, then verify the
actual PWA (including update/reload, confirmation, online and offline
recovery) on a device with a synthetic test address or a public test point.

## Release record

For each release retain:

1. Reviewed source document revisions, ledger verification, full CI status
   and exact Git commit.
2. Current DAR coverage report and reviewed outstanding issues (including
   explicit ambiguities). No blanket postcode routing to increase coverage.
3. Live public-location smoke-test results and exact production deployment SHA.
4. Actual PWA checks on supported platforms, including iOS installed PWA.
5. Confirmation that downloaded published data matches the intended reviewed
   publication and that offline mode retains a complete known-good snapshot.

The first two scripts are infrastructure: a real DAR export and independently
reviewed live fixtures are still required before full-region coverage can be
claimed. Do not equate passing CI with clinical validation or silently use
an older PDF as current official guidance.
