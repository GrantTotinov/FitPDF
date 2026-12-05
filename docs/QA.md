# Manual QA

Things `pnpm e2e`, `pnpm e2e:edge` and `pnpm e2e:firefox` cannot check. Run them on a real install (`pnpm build`, then load `.output/<browser>-mv3` unpacked) before a release.

## General

- [ ] Install: the FitPDF tab opens once. The toolbar button opens it again.
- [ ] Installing shows no permission warning (`storage` has none) and the details page lists no site access.
- [ ] Dark mode and light mode look right (all three tools, results, errors).
- [ ] Keyboard only: Tab reaches "Choose photos", every page button, the options and "Save as PDF". Focus stays on a page button after moving the page.
- [ ] A screen reader announces "Making your PDF..." and the result line.

## Photos to PDF

- [ ] Real phone photos (Android and iPhone JPEG, portrait and landscape) come out the right way up.
- [ ] iPhone HEIC photo: listed as "could not be opened", nothing else breaks.
- [ ] 30+ photos at once: cards appear, the PDF is made, the tab stays usable.
- [ ] Drag and drop from the file manager onto the page.
- [ ] Screenshot PNG with transparency: transparent parts are white, not black.

## Merge PDF

- [ ] A 200+ page PDF: cards appear quickly, pictures fill in, merge works.
- [ ] A bank statement or other PDF locked against editing: added and merged.
- [ ] A PDF that needs a password to open: listed as "protected with a password".
- [ ] A PDF with a fillable form: pages look the same in the result (fields are not fillable any more, see README).
- [ ] Result opens in Chrome's viewer, Acrobat Reader and the browser's print preview.

## Compress PDF

- [ ] A scanned PDF from a real scanner (often JPEG 2000 or JBIG2): compresses, page 1 preview looks right.
- [ ] A text-only PDF (an exported Word document): 1 MB target keeps text selectable.
- [ ] A 50-page scan to 500 KB: progress shows page numbers, the result arrives, also after switching to another tab and back.
- [ ] The downloaded file's size in the file manager is under the target (Windows shows KB as 1024 bytes, so it shows a slightly smaller number).
- [ ] Upload the result to a real form with a size limit.

## Firefox

`pnpm e2e:firefox` covers photos, merge (thumbnails, locked and broken files), both compress steps (also from a background tab) and remembered choices. By hand:

- [ ] The toolbar button opens the tab; installing opens it once.
- [ ] Drag to reorder pages, and drag and drop from the file manager.
- [ ] Saving a PDF: Firefox may open the downloaded PDF in a new tab (its own setting); the file is in Downloads either way.
- [ ] A scanned PDF with JPEG 2000 or JBIG2 images (wasm decoders).
