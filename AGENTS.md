# AGENTS.md

## Project shape

- AvelHub is a static, multi-page HTML/CSS/vanilla-JS app (student dashboard). There is **no root `package.json`, bundler, or build step**.
- Auth, database, and file storage are all **Supabase** (hosted). There is no application backend in this repo.
- Deployed to Vercel; `vercel.json` is the routing source of truth. `index.html` is only a meta-refresh to `/Public/Login/login.html`.
- `Private/` is an **abandoned Express/Mongoose stub**: `package.json` points at a `server.js` that does not exist, and nothing in the site imports it. Do not treat it as the backend or try to "fix" `npm start`; it is unused.

## Entrypoints and routing

- `vercel.json` rewrites define the public URLs: `/`, `/login`, `/signup`, `/homepage`, `/files`, `/about`, `/qpi` → files under `Public/`. Add a matching rewrite if a new page needs a clean top-level URL, and use `/Public/...` absolute links (existing pages do).
- Authenticated pages load the Supabase CDN script, then `/JSscript/core.js` (shared auth guard `requireAuth`, profile/avatar helpers, `uploadFileToStorage`, theme toggle, logout). The dashboard additionally loads `/JSscript/dashboard.js`. Login/signup are self-contained and duplicate their own Supabase client setup.
- `Public/Homepage/homepage.html` = dashboard; `FilesPage/filesPage.html` = class list; `QPICompute/QPI.html` = calculator; `About/about.html` = about.
- `Public/Homepage/FilesPage/2Y1S/class.html?id=<class id>` is the single class-detail page for **every** semester. The `2Y1S` folder name is historical; all class cards link here with `?id=`.

## Supabase data model

Tables used by the frontend: `profiles`, `classes`, `class_resources`, `tasks`, `exam_checklist`, `user_schedules`, `qpi_history`. Files use the `avelhub-storage` bucket. Login resolves usernames via the `get_email_by_username` RPC.

- The Supabase URL and **anon** key are hardcoded in `JSscript/core.js`, `Public/Login/login.html`, and `Public/Login/signup.html`. The anon key is public by design; never commit or inject a service-role key into client code.
- `profiles` rows are created client-side at signup and are needed for username/avatar display.

## Verification

- Characterization tests live in `tests/` (Node's built-in test runner + jsdom). First run `npm --prefix tests install`, then `npm --prefix tests test`. They load the real HTML, every inline script, and each local `<script src>` a page references against an in-memory Supabase mock, so no network or env vars are needed.
- No lint, typecheck, or formatter config exists. `Private/package.json` still has a placeholder `test` script that exits 1; do not use it.
- Browser-check routing with `npx vercel dev` from the repo root so `vercel.json` rewrites and clean URLs work. A plain static server serves `/Public/...` but 404s on `/homepage`, `/files`, etc.
- No local env vars are required for the frontend; credentials are already in the committed files.

## Gotchas

- Semesters are stored as display strings (`"2nd Year, 1st Semester"`), not the `2nd_1st` keys. The key→label map lives in `JSscript/dashboard.js` (`SEMESTER_MAP`), and the label list is hardcoded in `filesPage.html`'s `<select>`. Update both when changing semesters.
- Page chrome (sidebar, mobile drawer, avatar, logout, modals) is copy-pasted into each HTML page; there is no template/include system. Changing shared navigation or styling markup means editing every page.
- Shared-page scripts defensively use `window.supabaseClient || window.supabase` and `typeof requireAuth === 'function'` because script order and shared helpers vary per page. Preserve these fallbacks.
- Theme is persisted in `localStorage` as `dashboard-theme` (`"light"` vs anything else); auth guard reads `requireAuth()` and redirects unauthenticated users to `/Public/Login/login.html`.
- Shared theme tokens live in `Public/shared/css/base.css`, linked before the page stylesheet on all five authenticated pages. Page stylesheets keep their extra tokens (`--card-bg`, `--shadow-main`, `--table-row-hover`, FilesPage banner/badge tokens); Login/signup stay standalone.
- The calendar block in `JSscript/dashboard.js` early-returns on pages without `#calendarDays`; keep that guard so non-dashboard pages do not throw.
- `core.js` and `dashboard.js` are classic scripts sharing one global lexical scope. Do not declare the same top-level `const`/`let`/`class` name in both (currently `coreSupabaseClient` vs `supabaseClient`), or the page throws "Identifier ... has already been declared".
