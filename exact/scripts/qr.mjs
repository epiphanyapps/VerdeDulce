// The footer's "scan to order" QR codes (#77), one per language, as static SVGs in assets/qr/. Like the live site
// (web/src/components/SiteFooter.tsx), they're made ahead, not in the browser, so no visitor downloads an encoder
// for a value that never changes. Each encodes the same WhatsApp link as the order buttons, with that language's
// pre-filled message. Unlike the live site's transparent one, each sits on its own cream tile: the dark palette's
// sage footer is too dark for a phone camera to read forest-green modules against.
//
//   bun scripts/qr.mjs           write assets/qr/order-{es,en}.svg
//   bun scripts/qr.mjs --check   fail if they don't match messages/ (CI)
import QRCode from 'qrcode';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const app = resolve(import.meta.dir, '..');
const PHONE = '593963021783'; // web/src/lib/config.ts siteConfig.whatsapp.phone; the contract's orderUrl() matches
const check = process.argv.includes('--check');
let stale = [];
for (const l of ['es', 'en']) {
  const message = JSON.parse(readFileSync(resolve(app, `messages/${l}.json`), 'utf8')).menu.orderMessage;
  const url = `https://wa.me/${PHONE}?text=${encodeURIComponent(message)}`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b3e35', light: '#f2f1e4' } });
  const file = resolve(app, `assets/qr/order-${l}.svg`);
  if (check) { if (!existsSync(file) || readFileSync(file, 'utf8') !== svg) stale.push(file); }
  else writeFileSync(file, svg);
}
if (stale.length) { console.error(`qr: out of date: ${stale.join(', ')}; run \`bun scripts/qr.mjs\``); process.exit(1); }
console.log(check ? 'qr: codes match messages/' : 'qr: wrote assets/qr/order-{es,en}.svg');
