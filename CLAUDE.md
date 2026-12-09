# FitPDF: build brief

Cross-browser extension: a local PDF kit for getting files ready to upload. Three tools in one tab: Photos to PDF, Merge PDF, and Compress PDF to an exact size (100 KB, 200 KB, 1 MB...). Runs on the device, open source, no tracking. Owner: Grant, solo developer (also ships AI Exporter, PlainSight, PixelSave and Popless). Positioning: "Get your file ready to upload. Your files never leave your computer." The edge over the many small "offline PDF" clones is the exact-size compression, quality, no limits or paywalls, and translations. Source: the Downloads note "Петото Chrome разширение\_ локален PDF комплект – снимки към PDF, обединяване и компресиране до точен размер.md".

## Working rules

- Work milestone by milestone. At the end of each one: everything builds, tests pass, short summary, list what is unverified. On 2026-12-05 Grant asked to go through M2 to M5 without waiting for review in between: commit each milestone on a branch, open a PR at the end.
- Never give time estimates.
- Ask before adding a dependency not already in package.json.
- No network requests at all: no analytics, telemetry, remote config or remote code. PDF.js and its decoders ship inside the package.
- One purpose (store policy): "prepare PDF files for upload". Never publish Merge and Compress as separate extensions (duplicate functionality policy). No signing or annotating (Chrome's own PDF viewer does it since Chrome 145), no PDF to Word.
- If this brief is wrong (API behaves differently, store rule changed), say so and propose a fix.
- Check current official docs (Chrome extensions, MDN WebExtensions, WXT, PDF.js, pdf-lib) before relying on API details from memory.

## Conventions

- TypeScript `strict`. Code, comments, commits, README and GitHub text in English.
- Commits: short, imperative, human. No AI attribution anywhere.
- Bug fixes: test commit first, fix commit second. Branches: `description-issuenumber`.
- No em dashes in user-facing copy (UI strings, store listing, README, release notes).
- User-facing words are for non-technical people (students, older people, office workers): short, calm, concrete. Be honest about quality loss.
- Windows 11 + PowerShell: npm scripts must be cross-platform (Node scripts, no bash). Package manager: pnpm.
- Same stack and layout as Popless, PixelSave and PlainSight (`C:\Repos\Popless`, `C:\Repos\PixelSave`, `C:\Repos\PlainSight`): look there first before writing new tooling.

## Architecture (decided in M1)

- WXT, MV3 for Chrome, Edge and Firefox (`--mv3`). One vanilla TS page, `app.html`, with three tabs (`#photos`, `#merge`, `#compress`). The toolbar button opens it in a tab (a popup would close when the file picker opens); it also opens once on install.
- **Only `storage`, no host access.** Files come from the picker or drag and drop, results are saved with an `<a download>` click. CSP adds only `'wasm-unsafe-eval'` for the PDF.js decoders.
- Libraries: `@cantoo/pdf-lib` (MIT, maintained fork of pdf-lib: decrypts PDFs that are only locked against editing, more robust parsing) builds PDFs; `pdfjs-dist` (Apache-2.0) opens and draws them. `wxt.config.ts` copies the PDF.js worker, wasm decoders, fonts, character maps and licenses into `pdfjs/` (QuickJS left out).
- Photos to PDF and Merge PDF are one builder (`app/builder.ts`, two instances; both accept photos and PDFs). Pages are cards: rotate, move, remove, drag to reorder. Pages of one source are copied in one `copyPages` call, so shared fonts are copied once.
- Photos (`lib/images.ts`): PNG and upright or turned JPEG go in unchanged; the EXIF turn becomes the page rotation and the EXIF tag is reset (`lib/jpeg.ts`). WebP, GIF, BMP, AVIF and mirrored photos are redrawn as JPEG 0.92. Page size A4 / Letter / same as photo (96 dpi), paper turns to match the photo, margin none / small / large.
- Compress (`lib/compress.ts`), gentlest first, returns the first result under the target or the smallest it made: 1. save again compactly, 2. shrink the plain RGB/gray JPEG photos inside the PDF (text stays text; masks, CMYK and non-JPEG images are left alone), 3. turn every page into a JPEG at the same page size (text no longer selectable: the UI warns and shows a preview of page 1). Steps 2 and 3 binary-search a 10-level ladder (`lib/fit.ts`, from PixelSave). KB and MB are decimal, so a file under the target passes sites that count either way. A file that fits is downloaded right away; one that does not fit waits for a button.
- Password-protected PDFs and files that do not open are listed as "not added" and skipped.
- Remembered choices (`lib/settings.ts`, `storage.sync`, schema version + `migrate()`): page size, margin, target. Defaults: Letter where it is the norm (US, CA, MX, PH...: from `navigator.language`), A4 elsewhere; no margin; 200 KB. Presets 50, 100, 200, 300, 500 KB, 1, 2 MB (the sizes upload forms ask for, especially in India).
- Review prompt in the page after the third saved PDF (`storage.local` counter), dismissable forever. Footer: coffee/Sponsors/star, the other four extensions, version, source, report link (version/browser/language only). Stop button for compress (`AbortSignal` checked between photos and pages).

## Testing

- `pnpm test`: Vitest unit tests (EXIF orientation, page layout, size search, sizes and names, PDF building with real pdf-lib documents, locales).
- `pnpm e2e`: builds and runs the real extension in Playwright Chromium. Test photos are drawn in the page, test PDFs built with pdf-lib (including password-locked and edit-locked ones); results are downloaded and opened again with pdf-lib. `--screenshots` writes light/dark screenshots to `.output/screenshots`. Playwright is pinned to the version whose Chromium is installed.
- Manual checks automation cannot do: `docs/QA.md`.

## Milestones

- **M0 Scaffold + M1 MVP: done.** The three tools, page cards with rotate/move/remove/drag, EXIF handling, locked and broken files skipped, compress in three steps with presets and a custom size, "Need a smaller file? Compress it" from the builder, unit + e2e tests, CI.
- **M2 UI: done.** Icon (`store/icon.svg` -> `public/icon/*.png` via `pnpm store:assets`), remembered choices with locale defaults, review prompt, footer links, Stop, issue templates. 11 e2e checks.
- **M3 i18n: done.** 19 locales (bg de en es fr hi id it ja ko nl pl pt_BR ru tr uk vi zh_CN zh_TW); support, review and report strings shared with PixelSave. The store name and description use the local search words (КБ, Ko); the UI always shows KB/MB like the upload forms do. Register: formal (Sie, vous, вы, Anda, siz) except es, it, nl, pl, which use the informal form like PixelSave.
- **M4 Cross-browser: done.** `pnpm e2e:edge` (the 11 Chromium checks in the installed Edge) and `pnpm e2e:firefox` (WebDriver BiDi, 6 checks, in CI too; files go in through a DataTransfer, downloads are read from the profile). Found and fixed: PDF.js display rendering waits for animation frames, so turning pages into pictures stopped while the tab was in the background; pages are now rendered with the print intent.
- **M5 Store packaging: done.** `store/listing/<locale>.md` (19, title and short description = `extName`/`extDescription`, checked by `test/listing.test.ts`: FitPDF, JPG, KB at most 5 times), `store/privacy.md` (justifications, AMO reviewer notes), `PRIVACY.md`, `store/assets/` from `pnpm store:assets` (real runs with drawn sample documents), `docs/RELEASING.md`, release and submit workflows. Static site in `site/` (landing, compress to 200 KB / 100 KB, JPG to PDF, merge PDF, Bulgarian page; `test/site.test.ts`), published by `.github/workflows/pages.yml` once Pages is set to "GitHub Actions". Store links on the site and in the README point to the README until the stores approve (see RELEASING "After the first approval").
- **Later (v1.1+).** PDF to JPG, split PDF, HEIC to PDF (iPhone photos), page numbers. Ghostscript-WASM compresses better without losing text, but is AGPL-3.0: only if the repo moves to AGPL.

## Known limits (ponytail comments in code)

- Step 2 of compress shrinks plain JPEG photos only. PDFs with PNG/Flate, JPEG 2000 or CMYK images go straight from step 1 to step 3.
- Step 3 renders every page again for each try (about 4 tries) and everything runs on the page's main thread: a 100-page scan takes a while and the tab is busy meanwhile.
- WebP, GIF and mirrored photos lose a little quality (redrawn as JPEG 0.92).
- Merge keeps page content and annotations, but not bookmarks or the interactive form of the source PDFs. PDFs that PDF.js opens but pdf-lib cannot parse are skipped (they could be added as pictures).

## Decided by Grant (2026-12-05)

- Name: FitPDF. Public repo: https://github.com/GrantTotinov/FitPDF. Chrome Web Store publisher limit is 4 (more soon): no need to launch elsewhere first.
- Defaults are Claude's call, aimed at what people search for.
