# CLAUDE.md

## Project

Graniówki ([graniowki.pl](https://graniowki.pl)) — a map of the Tatra ridges. The user picks two points, the app finds the ridge traverse between them, shows the route variants for each section and computes a trip summary (time, average and maximum difficulty, rank, rappels, warnings, descriptions). An admin edits points, connections and routes.

## Status: static data, no backend

Since 2026-12-06 `main` has no database and no backend: the data is two JSON files in git, the logic runs in the browser and the app with its data is served from Firebase Hosting. Editing happens only in the development build (`npm start`), which saves the files through the Vite dev server; production gets the changes with a commit pushed to `main` (CI builds and deploys).

- `legacy` — frozen pre-migration state (ASP.NET Core API on Azure, C# model, WPF scraper). Do not develop it.
- `supabase-final` — the frozen Supabase version (Postgres with `get_tatra_data()` and admin SQL functions, Supabase Auth, migrations and pgTAP tests in `supabase/`, `tools/data-sync/publish.py`). Production ran it from 2026-10-31 until the static version is deployed. The data in `src/data/` was exported from its local database on 2026-12-06 (production plus the not yet published point moves and ridge lines). Do not develop it.
- `firebase` — an abandoned attempt with Firestore.
- The production Supabase project (ref `ianxfuclpdtcxoeljppt`) still exists; nothing on `main` uses it. Once the static version is deployed it can be paused or deleted by the user.

| Folder | Role |
|---|---|
| `TatraRidges.FrontEnd/` | React 19 on Vite (TypeScript 7, Redux Toolkit 2, react-leaflet 5, react-tooltip 6, react-select only in the admin panel), tests in Vitest; deployed to Firebase Hosting |
| `TatraRidges.FrontEnd/src/data/` | The data (see below) |
| `TatraRidges.FrontEnd/src/domain/` | Domain logic ported from C# (see below) |
| `TatraRidges.FrontEnd/data-files.ts` | Vite plugin (dev server only): `POST /__data` saves the data files and the manual entries of `tools/elevation` |
| `tools/elevation/` | Python scripts computing ridge lines and profiles from terrain models (see below) |
| `.github/workflows/frontend.yml` | CI: on a push or pull request touching the frontend (or the manual entries of `tools/elevation`): `npm ci`, `vitest run`, `npm run build`; a push to `main` then deploys the build to the live channel of the Firebase project `graniowki` with the service account in the repository secret `FIREBASE_SERVICE_ACCOUNT_GRANIOWKI` |

## Data (`TatraRidges.FrontEnd/src/data/`)

- `tatra-data.json` — `TatraData` (`src/domain/types.ts`): `points`, `ridges` with embedded `routes` (guide description fields folded into the route), `params` (dictionaries). Adjectives keep their order: the order of adjective groups decides the word order in descriptions.
- `ridge-geometry.json` — `RidgeGeometry[]` (`src/store/ridge-geometry.ts`), sorted by id: `line` (`[[lat, lng], …]` from `pointId1`, simplified with 25 m, ends exactly at the points) and `profile` (heights in metres every 2 m along the exact ridge from `pointId1`). An empty `profile` marks a line drawn by hand, waiting for `tools/elevation`. A ridge without an entry is drawn straight.
- Format (shared by `data-files.ts` and `tools/elevation/data_files.py`, guarded by `data-files.test.ts`): the root and its members expanded with tabs, every array element on one line, so a diff shows only the changed point, ridge (with its routes) or line. Coordinates have 6 decimal places.
- Ids of new points, ridges and routes are the largest id + 1 (`src/domain/commands.ts`).
- The app loads both files with `?url` imports and `fetch` (`src/store/app-data.ts`): in the build they are assets with hashed names, about 58 KB and 92 KB gzip.
- `src/data/data.test.ts` checks what the app and `src/domain` take for granted, on the files themselves: unique ids, ridges between two different existing points with no cycle (`findRidge` would return the whole cycle), routes using only known dictionary entries and one adjective per group, lines from `pointId1` exactly to `pointId2`, no empty profile, plausible heights. CI runs it before every deploy.
- Hosting (`firebase.json`): `/assets/**` is cached for a year (`immutable`), `/` and `/index.html` with `no-cache`, so a deploy reaches returning visitors at once. No SPA rewrite: the app has one page (state in the query string), and a missing file must be a 404 (`public/404.html`), not `index.html` cached for a year under an old asset's name.

## Editing workflow

1. `npm start` in `TatraRidges.FrontEnd/`, the wrench button (`#button-admin`, only in DEV, no sign-in) opens the admin panel: move or delete points, add ridges and routes, draw ridge lines („Popraw linię grani”).
2. Every write runs the pure commands of `src/domain/commands.ts` (and `setRidgeLine` in `src/store/data-admin.ts`) on the data in memory and sends the changed files to `POST /__data`; the data in memory changes only after the files are saved. Like the old SQL functions (and their trigger): moving a point drops the lines of its ridges and records the point in `tools/elevation/manual-points.json`; a drawn line goes to `ridge-geometry.json` with an empty profile and to `manual-lines.json`; deleting a point deletes its ridges with their routes and lines. Deliberate changes from C#: a ridge from a point to itself is refused, coordinates are rounded to 6 decimal places.
3. The dev server does not watch `src/data/` (the panel already has the changed data); reload the page after the scripts changed the files. A page that was not reloaded cannot overwrite them: it remembers the version of both data files as loaded (`src/data-version.ts`, cyrb53 of the text with LF line ends, shared by the page and the dev server) and sends it with every save; `data-files.ts` answers 409 („Odśwież stronę i powtórz zmianę”) when a file on disk has another version, otherwise saves and returns the new versions. (It happened once: a stale page put empty profiles back on 40 recomputed ridges.)
4. After moved points or drawn lines: review the new entries in `manual-points.json`/`manual-lines.json` (e.g. snap a point that missed its summit to the LIDAR top, with the reason), then in `tools/elevation`: `analyze.py`, `export_data.py`. Check `git diff`; `npx vitest run src/data` fails while a profile is still empty.
5. Commit and push to `main`: CI (`.github/workflows/frontend.yml`) tests, builds and deploys.

## tools/elevation

Python scripts computing ridge lines and profiles of all ridges from the terrain models; `.venv/` (Python 3.12, `pip install -r requirements.txt`) and `data/` are outside git. `data_files.py` holds the paths of the app's data files and their format; `config.py` (`load_tatra_data`) reads `tatra-data.json` and applies `data/point-corrections.json`, then `manual-points.json`.

- Terrain: Polish NMT GUGiK (`download_nmt.py`, WCS) and Slovak DMR 5.0 ÚGKK SR (`export_sk.py` orders a cut-out from the MAPKA export, delivered by e-mail as a link; `import_sk.py` turns it into the same PL-1992 tiles, shifted by the measured Bpv − EVRF2007 difference, +0.18 m).
- `analyze.py` → `data/points.json`, `data/ridges.json`. A point more than 25 m from the OpenStreetMap peak or saddle of the same Polish or Slovak name, within 350 m, is searched for around the OSM object instead (`download_osm.py` → `data/osm-points.json`, `osm.py`); the position itself always comes from LIDAR. Approximate heights (`precisedEvaluation` false) are only a weak hint.
- `correct_points.py` adds points confidently matched to a LIDAR summit or notch by ≥ 5 m to `data/point-corrections.json`; points with no matching landform stay put and go to the review list. Full run: `analyze.py`, `correct_points.py`, `analyze.py`, `export_data.py`. Don't rerun `correct_points.py` just to recompute ridges after manual changes: it adds new automatic corrections.
- `export_data.py` writes into `src/data/`: positions of corrected and manual points that differ in `tatra-data.json`, and the lines and profiles of computed ridges into `ridge-geometry.json` (only where both points still lie where `analyze.py` had them; ridges it did not compute keep their entries, entries of deleted ridges go). Exported lines never turn back along the chord and never cross another ridge (else straight); two ridges from a common point may run together until the ridge splits (`SHARED_GAP`, e.g. Brdarowy Przechód and Turkowa Przełęcz from Wielka Kopa Koprowa), only a crossing beyond that shared stretch counts.
- `manual-points.json` (in git) — points placed by hand, with the reason: their position wins over corrections and `analyze.py` takes it as is. OSM sometimes names the wrong summit (e.g. in the Zadni Gerlach ridge); the pl.wikipedia coordinates of Tatra summits come from LIDAR and match the model within 1–2 m, so they settle doubtful cases.
- `manual-lines.json` (in git) — ridge lines drawn by hand (`{ridge id: {name, line from pointId1, reason}}`): `analyze.py` looks for the ridge only within 15 m of that line (`HINT_CORRIDOR`, cells outside cost `HINT_PENALTY` times more) and `export_data.py` simplifies such ridges with 5 m instead of 25 m.
- Both manual files keep insertion order (the dev server parses the order from the text: JavaScript objects would sort numeric keys).
- `preview/` — page with the line smoothing slider; launch config `elevation-preview` serves the repository root, open `/tools/elevation/preview/`.

## Domain module (`TatraRidges.FrontEnd/src/domain/`)

Pure TypeScript port of the C# model and API services, with no React dependency. It takes `TatraData` and returns results in the exact JSON shape the ASP.NET API returned (`routeTime` as a .NET TimeSpan string, e.g. `"1.02:30:00"`); the store keeps these results (`src/store/routeTypes.ts` builds on the domain types).

- `queries.ts` — read side: `getMountainPoints`, `getRidges`, `getRouteBetweenPoints`, `getRouteSummary`, `getParameters`.
- `commands.ts` — admin writes as pure functions (`movePoint`, `deletePoint`, `addConnection`, `addRoute`) with validation and ridge cycle detection; used by `src/store/data-admin.ts`.
- `csharpParity.test.ts` compares results with `__fixtures__/csharp-golden.json`: the output of the original C# code (now only on `legacy`) for `__fixtures__/scenarios.json`. Never edit the golden file by hand; a deliberate change gets an explicit override in a test.
- Deliberate change from C#: `getRouteSummary` reports route direction the same way as `getRouteBetweenPoints` (the C# `RoutesConverter` flipped routes stored with `consistentDirection = false`). C# quirk kept on purpose: `Math.Round` rounds halves to even (`roundHalfToEven`).

## Frontend — where things are

- Data actions (`src/store/map-actions.ts`, `saveRidgeLine` in `line-edit-slice.ts`) are thunks made by `withNotifications` (`src/store/with-notifications.ts`): the spinner (with the data sources for the first loads of points and ridges), the operation, then success or the error's message; the result goes into the store with typed actions, and the thunk resolves to true when it succeeded (`SearchManagePanel`, `url-sync.ts` and point dragging rely on it). `store/data-actions.test.ts` freezes what they do (state, notifications, result, saved files); a deliberate change updates its expectation.
- `src/store/app-data.ts` — loads `tatra-data.json` once per page load and `ridge-geometry.json` (`loadRidgeGeometry`); `readData(query)` runs a query of `src/domain` on the data, `writeData(write)` passes an `AdminWrite` (`movePoint`, `deletePoint`, `addConnection`, `addRoute`, `setRidgeLine`) to `src/store/data-admin.ts`, loaded on demand and only in the development build: production builds contain neither it nor the admin panel and refuse writes with a Polish message.
- `src/store/data-admin.ts` — applies the write with the commands of `src/domain` (`addConnection` returns the new ridge's id, `addRoute` the route's id and the ridge it created, if any), then `POST /__data`.
- Development-only parts (`import.meta.env.DEV`): `app-data.ts`, `MainFunctions.tsx` (admin panel), `SearchManagePanel.tsx` (wrench), `RidgeMapContainer.tsx` (line editor).
- Page address: `src/store/url-state.ts` reads and writes `?m=lat,lng,zoom&from=&to=&r=routeId.routeId…` (`r` only while the route is shown; `l=` from old links with the removed Jawg layer is ignored — the map has one layer, OpenTopoMap, set in `MountainMap.tsx`); `src/store/url-sync.ts` (`startUrlSync` in `index.tsx`) restores the points and route once the points are loaded, then keeps the address in step with `history.replaceState` (no history entries). The section path comes from `from`/`to` (ridges form a tree); `r` only picks variants, matched by route id, and unknown ids fall back to the default variant. `center-slice` takes its initial view from the address.
- Phone layout (below 576 px): the shown route's sections hide the map; the round button in the route header (`#button-route-map`, only on phones) toggles `ui.routeMapShown`, which shows the map with only the panel's header above it, so the button stays in place (reset by a new search and by leaving the route). `components/ridge-map/MapResize.tsx` calls `invalidateSize` and fires `mapshown` right after the switch (a ResizeObserver runs only with rendering, which a browser may hold back) and on any other size change; `RouteFit` adds its `mapshown` listener once, since React runs all effect cleanups of a commit before the new effects.
- Left panel: no navigation bar. The search panel's row (`SearchManagePanel`) has the „?” button (help, also on phones) and, only in DEV, the wrench (`#button-admin`, the admin panel). The help and the admin panel have `RouteHeader` with „Wróć do wyszukiwania”.
- Ridge lines and profiles: `store/ridge-geometry-slice.ts` loads them once in the background (dispatched in `index.tsx`); `store/ridge-geometry.ts` rounds the stored line (Chaikin, 4 steps), checks that its ends still are the ridge's points (`orientedGeometry`; otherwise straight line and straight profile) and cuts the profile by route type (2 — teeth narrower than 24 m, 3 — features narrower than 120 m). `LineConnection` draws the line, `store/route-profile.ts` + `left-panel/route/Chart.tsx` draw the route profile as SVG at the same scale across and up: a short route fills the panel's width, a longer one gets 0.5 px/m and scrolls horizontally; the plot is at most 200 px high.
- Drawing ridge lines by hand (development build only): the admin part `line` (`left-panel/admin/LineEditPanel.tsx`, button „Popraw linię grani”) makes every `LineConnection` clickable through a wide invisible polyline; the picked ridge goes to `store/line-edit-slice.ts` (`ridgeId`, `saved`, `draft` from point1 to point2, vertices rounded to 6 decimals, ends never move) and is drawn by `ridge-map/LineEditor.tsx` (lazy, only in DEV): the rounded line as the map shows it, dashed segments, draggable vertices (double click removes), and handles halfway along each segment that add a vertex (click or drag). Saving (`saveRidgeLine` → `setRidgeLine`) puts the line into `ridgeGeometry` with an empty profile; `route-profile.ts` treats a profile shorter than 2 samples as missing.
- Point symbols: one canvas for all points (`ridge-map/basics/PointSymbolsLayer.tsx`, pane `pointsPane` above the ridge lines), each point a `CircleMarker` subclass that draws its symbol (`drawPointSymbol` in `pointSymbols.ts`, the same shapes as the SVG icons of the point search list) and keeps Leaflet's hover, tooltip and click. A marker with an SVG for each of ~780 points took most of the page start. While a ridge line is being picked the pane takes no mouse events. The renderer is created anew in the same effect as the symbols: Leaflet does not redraw a canvas added again after its removal (StrictMode).
- Fitting the map to the route: `centerActions.requestRouteFit()` (dispatched after a successful search in `SearchManagePanel` and for a link with a route but no `m`) makes `components/ridge-map/RouteFit.tsx`, inside the `MapContainer`, call `fitBounds` on the route's points (zoom at most 15; while the map is hidden on a phone, once it is shown again). A link with points but no route and no `m` moves the map to those points instead (`requestPointFocus` with both ends).
- Finding a point by name: both point boxes are fields (`left-panel/points/PointSearch.tsx`, a combobox). `store/point-search.ts` matches the name and the alternative (mostly Slovak) name without case or diacritics (`getMountainPoints` returns `alternativeName`), whole text first, then every word as a word start. Picking sets that end with `pointsActions.setPoint` (the other end's point swaps the ends) and moves the map with `centerActions.requestPointFocus` (`components/ridge-map/PointFocus.tsx`). Below 576 px the list opens upwards, over the map.
- Tooltips: one `react-tooltip` instance in `App` (`src/components/ui/Tooltip.tsx`, id `tooltip`); elements opt in with `data-tooltip-id="tooltip"` and `data-tooltip-content`. None on touch screens (`(pointer: coarse)`): a tap left the tooltip over the button. Point names on the map are Leaflet tooltips and stay.
- Data action thunks are dispatched with `useAppDispatch` (`src/hooks/use-app-dispatch.ts`); plain `useDispatch` is typed for plain actions only. `React.lazy` components are declared at module level: created during render they suspend again on every render under React 19.

## Commands

From `TatraRidges.FrontEnd/`:

```bash
npm start            # Vite dev server at http://localhost:3000, with the admin panel
npm test             # Vitest (watch); `npx vitest run` for one run
npm run build        # tsc, then vite build into build/
firebase deploy --only hosting   # by hand; normally CI deploys a push to main
```

From `tools/elevation/` (with `.venv`):

```bash
python analyze.py
python export_data.py
```

## Files outside git

Ignored, do not commit or print: `TatraRidges.FrontEnd/src/config.dev.json` (the old API's address, no longer read), the leftover `TatraRidgesAPI/appsettings.json`, if present (connection string with the password of the production Supabase `postgres` user — read only the host if needed, never the password) and `TatraRidgesAPI/*.PublishSettings` (Azure deploy credentials).

## Conventions

- UI text, error messages and commit messages are in Polish.
- Domain results must stay identical to the C# implementation unless a change is deliberate; `csharpParity.test.ts` guards this.
- CI runs on Linux, where file names are case-sensitive; Windows and git with `core.ignorecase` do not see a rename that only changes case (`description.tsx` was tracked while imports said `./Description`). Rename such a file with `git mv -f`.
- Frontend code is formatted with Prettier (`TatraRidges.FrontEnd/.prettierrc.json`): tabs, no semicolons, `arrowParens: avoid`, `trailingComma: es5`, width 80. About half of the older files do not match it yet; format a file only in a commit of its own.
