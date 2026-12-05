# Privacy answers and reviewer notes

The policy text lives in [PRIVACY.md](../PRIVACY.md), so there is only one copy to keep up to date. Privacy policy URL for the store forms: https://github.com/GrantTotinov/FitPDF/blob/main/PRIVACY.md

## Chrome Web Store "Privacy practices" tab

Single purpose: "Prepare PDF files for upload: make a PDF from photos, merge PDF files and compress a PDF to a size the user chooses, all locally in the browser."

Data usage: tick nothing. No data is collected or transmitted.

Permission justifications:

- `storage`: remembers the user's last choices (page size, margin, target size) and keeps a local count of saved PDFs, used for a one-time review prompt.
- No host permissions. Files come from the file picker or drag and drop; results are saved with a download link in the extension's own page, so the `downloads` permission is not needed either.
- Remote code: none. PDF.js (`pdfjs-dist`) and pdf-lib (`@cantoo/pdf-lib`) are bundled. The CSP adds `'wasm-unsafe-eval'` only so the extension page can compile the WebAssembly decoders that ship with PDF.js in `pdfjs/wasm/` (JPEG 2000 images and colour profiles in scanned PDFs); it does not allow `eval`.

## AMO

- Data collection: `{"required": ["none"]}`. Nothing about the user is collected or sent.
- Compatibility: Firefox desktop. Not tested on Firefox for Android yet.
- Source code: upload `fitpdf-<version>-sources.zip`.

Reviewer notes (paste into the submission):

> Build: Node 22.18+ and pnpm 12. Run `pnpm install --frozen-lockfile && pnpm build:firefox`; the output is `.output/firefox-mv3`. The bundle is minified by Vite, not obfuscated.
>
> Third-party files copied unmodified from the npm package `pdfjs-dist` (version in `package.json`, see the `build:publicAssets` hook in `wxt.config.ts`): `pdfjs/pdf.worker.min.mjs`, `pdfjs/wasm/*`, `pdfjs/cmaps/*`, `pdfjs/standard_fonts/*`, `pdfjs/iccs/*` and `pdfjs/LICENSE`. They are the files of https://www.npmjs.com/package/pdfjs-dist at that version.
>
> The extension makes no network requests. Files are read from the user's file picker or drag and drop and saved with an `<a download>` link.

## Listing wording

No competitor names anywhere in the listings: naming other PDF tools can count as keyword spam. Each key phrase appears at most 5 times per listing (`test/listing.test.ts` checks FitPDF, JPG and KB). Duplicate functionality policy: Photos to PDF, Merge PDF and Compress PDF stay one extension; never publish them separately.
