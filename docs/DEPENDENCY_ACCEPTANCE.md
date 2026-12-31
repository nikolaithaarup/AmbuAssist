# AmbuAssist dependency review · 31 December 2026

**Scope.** Draft #115, starting at `3efb2d23ca1e1e6868946c6e52d7fcd6de71d2bd`. This is a dependency and input-path review of the candidate. No active probes against a service, production changes, or claims about a deployed binary. The findings apply to this lockfile and the npm advisory database at review time.

| npm audit view | Before | Revised | Critical | High | Moderate | Low | Distinct advisory URLs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full graph | 43 | 32 | 2 → 0 | 14 → 10 | 25 → 21 | 2 → 1 | 117 → 45 |
| Omit dev | 29 | 19 | 2 → 0 | 9 → 5 | 17 → 14 | 1 → 0 | 113 → 43 |

The totals count package names including their affected parents. The URL column counts unique advisory links on the underlying packages. Expo installs tooling under regular dependencies. An omit-dev audit therefore includes more than the shipped application. Older CI counts reflect an earlier registry snapshot.

## What changed

- [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) 7.0.6 → 7.1.2 via Expo CLI → @expo/spawn-async and test tooling. The critical issue concerns untrusted arguments at a Windows process launch. The app does not expose a process launcher and project CI runs on Ubuntu. The update also covers [Windows argument handling](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) and the [later command-name advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f).
- [websocket-driver](https://github.com/advisories/GHSA-v36f-rjg3-3v46) 0.7.5 → 0.8.3 via Firebase Realtime Database → faye-websocket. The critical advisory concerns a server parsing a remote client message. The app imports Firebase App and Firestore. Neither API endpoint serves WebSocket connections. The updated driver and its extension library are within their parents' declared ranges.
- Updated the [gRPC pin](https://github.com/advisories/GHSA-f596-whhp-79r4) to 1.14.6. Two version-constrained overrides address [semver](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) in Expo Router and [PostCSS](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp) in Metro. They widen the affected minor ranges on the same major. Remove each when the parent accepts a fixed version and recheck exports. Babel's semver stays on 6.3.2.
- Updated affected transitive versions within allowed ranges, including ws 6/7/8, node-forge, js-yaml 3/4, fast-xml-parser, terser and ua-parser-js. Upgraded tar and glob to the latest compatible versions resolved in this review. Some findings remain. No direct Expo, React Native, Router, Firebase or application version changes. No forced major updates. Rejected a broader audit-fix trial that proposed unrelated package changes and downgrades.

## Where the dependencies run

- A local unminified Expo web export generated 40 static routes. A temporary observer recorded the keys of Metro’s completed `buildGraphForEntries` dependency maps. The 1,032-module client and 1,193-module static renderer both included Firebase App, Firestore, query-string and decode-uri-component. Neither graph included cross-spawn, websocket-driver, faye-websocket, @firebase/database, tar, image-size, glob, minimatch or uuid. Only the renderer included gRPC. This checks local JavaScript module paths, excluding native platform binaries, copied public assets and the separate server endpoints. The earlier attempts with source maps exhausted local memory. No maps were published.
- The two server entries were independently bundled in memory using esbuild with `bundle: true`, `platform: 'node'` and `metafile: true`. The geocoder includes local geocode access and geocoder modules, proj4 and Node's built-in buffer. The Watch endpoint has no imported modules. This checks static dependencies of the candidate, excluding hosting infrastructure.
- Expo Router 6.0.24 calls `query-string.stringify` in `build/fork/getPathFromState.js` and `getPathFromState-forks.js`. For incoming parameters, `getStateFromPath-forks.js` uses URL search parameters. React Navigation core has its own local `queryString.js`. Seven synthetic route checks passed while replacing the installed decoder's export in a temporary Node process with a function that throws. They covered Danish letters, percent, plus, ampersand, empty value, repeated keys and a lone percent. This checks these paths only.
- The separate OCR preparation step resolves Tesseract.js 6.0.1, core 6.0.0 and English data 1.0.0 outside the main lock. A temporary lock of those exact direct packages reported zero npm findings across 14 dependencies. That result does not verify the prebuilt worker, WASM, trained data, Watch assets or a later transient resolution. Pin the OCR dependency tree and verify asset hashes before relying on repeatable production outputs.

## Remaining risks and actions

| Source of findings | Reachability and release action |
| --- | --- |
| [decode-uri-component 0.2.2](https://github.com/advisories/GHSA-qr28-fpjm-wq7f) via query-string 7.1.3 | The [earlier decoding issue](https://github.com/advisories/GHSA-vcc3-ghjq-m6fr) and subsequent resource exhaustion concern parsing untrusted text. No call to this decoder identified for the reviewed routes. Avoid introducing query-string.parse. Recheck deep links after any router change. The patched 0.5.1 is ESM and outside ^0.2.2 for this CommonJS caller. Upgrade the router stack with Android, iOS and web deep-link tests before closing. |
| [tar 7.5.24](https://github.com/advisories/GHSA-q375-c72j-q2hj), [image-size 1.2.1](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq) | Expo CLI archive handling and Metro asset parsing remain build risks, including archive path errors and hangs when parsing certain [image formats](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr). No API input is sent through these tools. Treat build assets and archives as untrusted until reviewed. Use disposable, least-privilege builds without release credentials for external contributions. Track compatible Expo/Metro releases with corrected tar and image-size majors. |
| [glob 13](https://github.com/advisories/GHSA-qxr8-q827-836c), [minimatch 9/10](https://github.com/advisories/GHSA-g3hv-75wg-m249), [uuid 7/9](https://github.com/advisories/GHSA-w5hq-g745-h8pq) | Build patterns and filenames can affect traversal and resource use. Review project patterns and restrict build inputs. Xcode generation uses uuid.v4(), outside the reported caller-supplied buffer path. Older uuid also occurs in development-only Google tooling. Upgrade Expo plugins and Admin SDK under integration tests. |
| [parse5 7](https://github.com/advisories/GHSA-wp8c-jm64-5g84), [esbuild 0.27.7](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr) | jsdom/Jest parses test HTML. Keep fixtures controlled. The esbuild issue affects a Windows development file server. Project scripts use tsx without that server. Do not expose a development server. Test a tsx 4.x refresh with its 0.28.1+ binary set and a compatible Jest/jsdom upgrade separately. |

The five high omit-dev entries are the three individual packages decode-uri-component, tar and image-size plus the parents query-string and expo-router. Re-evaluate the residuals with the build owner before release. A new input path, server-side parser, external archive or untrusted build asset changes this assessment.

## Recheck

From the repository root, use a clean checkout and the Node version from CI. Audit commands are expected to exit nonzero while residual findings exist. Keep source maps out of public outputs.

```sh
npm ci
npm ls --all
npm audit --json > /tmp/aa-audit.json
npm audit --omit=dev --json > /tmp/aa-omit-dev.json
npm ls --all --omit=dev cross-spawn websocket-driver query-string decode-uri-component tar image-size
npm test -- --runInBand
npm run typecheck
EXPO_PUBLIC_APP_ORIGIN=http://127.0.0.1:4173 npm run web:export
```

To inspect the local graph on this locked Metro version, save the following as a temporary CommonJS file outside the repository. Run the command below the snippet from the checkout. The observer reads the resolved dependency names and returns the original graph unchanged.

```js
const { default: Bundler } = require(process.cwd() + '/node_modules/metro/src/IncrementalBundler.js')
const build = Bundler.prototype.buildGraphForEntries
Bundler.prototype.buildGraphForEntries = async function (...args) {
  const graph = await build.apply(this, args)
  const paths = [...graph.dependencies.keys()]
  const matches = paths.filter(p => /node_modules\/(cross-spawn|websocket-driver|faye-websocket|@firebase\/(database|firestore)|@grpc\/grpc-js|query-string|decode-uri-component|tar|image-size|glob|minimatch|uuid)\//.test(p))
  console.log(args[0], paths.length, matches)
  return graph
}
```

```sh
EXPO_PUBLIC_APP_ORIGIN=http://127.0.0.1:4173 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 CI=1 \
  node --require=/tmp/aa-observer.cjs node_modules/expo/bin/cli export \
  --platform web --max-workers 1 --no-minify --output-dir /tmp/aa-local-graph
```

The revised lockfile is 621,779 bytes with SHA-256 `68d613b3dd7a4410b6563ea44ae4efa2ca90e6eb05d5d1ae6db0ea3b32faefbf`. Independent Linux smoke checks passed for cross-spawn argument preservation, an in-memory WebSocket client/server text round trip, semver subset evaluation, PostCSS parsing and gRPC module import. Windows process launching was not tested.

Local checks included npm 11.21.3 on Node 24.24.0, an incremental installation matching the revised lock, no invalid versions in npm ls, and clean-install dry runs using npm 10.9.4 and 11.21.3. Use the exact PR CI run for the clean Ubuntu installation, complete tests, typecheck, browser and policy results.
