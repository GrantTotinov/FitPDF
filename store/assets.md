# Store assets

## Ready to upload (`store/assets/`, made by `pnpm store:assets`)

The same script also writes the toolbar icons in `public/icon/` from `store/icon.svg`. The screenshots are real runs of the built extension with sample documents drawn on the spot (no real person's documents).

| File                         | Size       | Use                                                    |
| ---------------------------- | ---------- | ------------------------------------------------------ |
| `1-compress.png`             | 1280 x 800 | Screenshot 1, all stores                               |
| `2-photos.png`               | 1280 x 800 | Screenshot 2, all stores                               |
| `3-merge.png`                | 1280 x 800 | Screenshot 3, all stores                               |
| `4-privacy.png`              | 1280 x 800 | Screenshot 4, all stores                               |
| `promo-small-440x280.png`    | 440 x 280  | Chrome small promo tile (required), Edge optional tile |
| `promo-marquee-1400x560.png` | 1400 x 560 | Chrome marquee, Edge large tile (optional)             |
| `edge-logo-300.png`          | 300 x 300  | Edge Add-ons logo                                      |
| `store-icon-128.png`         | 128 x 128  | Chrome Web Store icon (96 px artwork, 16 px padding)   |

## Required sizes

| Asset              | Chrome Web Store                               | Edge Add-ons (TODO(verify) in Partner Center) | Firefox AMO                      |
| ------------------ | ---------------------------------------------- | --------------------------------------------- | -------------------------------- |
| Extension icons    | 16, 32, 48, 128 px PNG in the package          | same package icons                            | same package icons (48, 96 used) |
| Store icon         | 128 x 128 PNG (artwork 96 x 96, 16 px padding) | 300 x 300 PNG logo                            | taken from the package           |
| Screenshots        | 1280 x 800 (or 640 x 400), 1 to 5              | 1280 x 800 (or 640 x 480), up to 10           | 1280 x 800 recommended, up to 10 |
| Small promo tile   | 440 x 280 (required)                           | 440 x 280 (optional)                          | n/a                              |
| Marquee promo tile | 1400 x 560 (optional)                          | 1400 x 560 (optional)                         | n/a                              |
