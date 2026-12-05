# FitPDF

Get your files ready to upload: make a PDF from photos, merge PDFs, and compress a PDF to the exact size a website asks for. Free and open source. Your files never leave your computer.

- **Photos to PDF:** JPG, PNG, WebP and more. Put them in order, rotate them, choose A4, Letter or the size of the photo, with or without a margin. Phone photos come out the right way up.
- **Merge PDF:** combine PDF files and photos. See every page, change the order, rotate or remove pages.
- **Compress PDF to a size:** 100 KB, 200 KB, 500 KB, 1 MB, 2 MB or your own number. FitPDF tries the gentlest way first: text stays text whenever possible. If pages have to be turned into pictures to fit, it tells you and shows you the result first.
- **No upload, no limits:** everything runs in your browser. No account, no daily limit, no watermark.
- **No access to websites:** FitPDF cannot read the sites you visit. It only sees the files you give it, and its one permission stores your last choices.

Built for Chrome, Edge and Firefox (Manifest V3). Available in 19 languages. Website and guides: https://granttotinov.github.io/FitPDF/

## Install

Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons: coming soon.

Until then, download the zip for your browser from [Releases](https://github.com/GrantTotinov/FitPDF/releases), unzip it, open `chrome://extensions` (or `edge://extensions`), turn on Developer mode and choose "Load unpacked".

## Privacy

Your files are opened, combined and compressed inside your browser and never uploaded. No analytics, no tracking, no remote code. Details: [PRIVACY.md](PRIVACY.md).

## Known limits

- Compressing a lot can turn pages into pictures, so their text can no longer be selected or searched. FitPDF says so when it happens.
- Password-protected PDFs are skipped.
- Merged PDFs keep their pages, but not bookmarks or fillable form fields.
- HEIC photos (iPhone) are not supported yet.

## Development

Needs Node 22.18+ and pnpm.

```sh
pnpm install
pnpm dev          # Chrome with live reload
pnpm test         # unit tests
pnpm e2e          # real extension in Playwright Chromium, test files made on the spot
pnpm build        # Chrome, Edge and Firefox builds in .output/
pnpm e2e:edge     # the same checks in the installed Microsoft Edge
pnpm e2e:firefox  # Firefox checks over WebDriver BiDi (needs Firefox)
pnpm store:assets # toolbar icons and store images from store/icon.svg and real runs
```

Releasing: [docs/RELEASING.md](docs/RELEASING.md). Manual checks: [docs/QA.md](docs/QA.md).

## Credits

[PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0) and [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (MIT). Their licenses ship with the extension.

## License

MIT
