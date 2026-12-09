import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

const PDFJS = resolve('node_modules/pdfjs-dist');

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // storage only (remembered choices, no install warning). No host access: everything happens in
    // the extension's own tab, files come from the file picker or drag and drop, results are saved
    // with a download link.
    permissions: ['storage'],
    action: { default_title: '__MSG_extName__' },
    // 'wasm-unsafe-eval' lets the bundled PDF.js decoders compile their WebAssembly (JPEG 2000,
    // JBIG2 and color profiles in scanned PDFs). It allows WebAssembly only, not eval, and only code
    // shipped inside the extension.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'fitpdf@granttotinov',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
  hooks: {
    // PDF.js loads its worker, decoders, fonts and character maps by URL: they ship as files in
    // pdfjs/, next to its license. QuickJS is left out: it only runs JavaScript inside PDFs.
    'build:publicAssets': (_wxt, files) => {
      files.push(
        {
          absoluteSrc: resolve(PDFJS, 'build/pdf.worker.min.mjs'),
          relativeDest: 'pdfjs/pdf.worker.min.mjs',
        },
        { absoluteSrc: resolve(PDFJS, 'LICENSE'), relativeDest: 'pdfjs/LICENSE' },
        {
          absoluteSrc: resolve('node_modules/@cantoo/pdf-lib/LICENSE.md'),
          relativeDest: 'licenses/pdf-lib.md',
        },
      );
      for (const dir of ['cmaps', 'standard_fonts', 'iccs', 'wasm']) {
        for (const name of readdirSync(resolve(PDFJS, dir))) {
          if (!/quickjs/i.test(name)) {
            files.push({
              absoluteSrc: resolve(PDFJS, dir, name),
              relativeDest: `pdfjs/${dir}/${name}`,
            });
          }
        }
      }
    },
  },
  zip: {
    excludeSources: ['store/**', '.playwright-mcp/**'],
  },
});
