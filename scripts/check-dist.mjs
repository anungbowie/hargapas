// Cek cepat hasil build sebelum deploy: base path benar, semua aset yang dirujuk ada, manifest lengkap.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = '/hargapas/';
const dist = 'dist';
const fail = (m) => { console.error('❌', m); process.exitCode = 1; };
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|#)/.test(u));
for (const r of refs) {
  if (r.startsWith('/') && !r.startsWith(BASE)) fail(`Path tanpa base ${BASE}: ${r}`);
  const file = r.startsWith(BASE) ? r.slice(BASE.length) : r;
  if (!existsSync(join(dist, file))) fail(`Aset tidak ada: ${r}`);
}
const mf = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
for (const k of ['name', 'short_name', 'start_url', 'scope', 'display', 'theme_color', 'background_color', 'icons']) if (!mf[k]) fail(`manifest tanpa ${k}`);
if (mf.start_url !== BASE || mf.scope !== BASE) fail('start_url/scope manifest harus ' + BASE);
const sizes = mf.icons.map((i) => `${i.sizes}:${i.purpose ?? 'any'}`);
for (const need of ['192x192:any', '512x512:any', '512x512:maskable']) if (!sizes.includes(need)) fail(`ikon ${need} tidak ada`);
for (const i of mf.icons) if (!existsSync(join(dist, i.src))) fail(`file ikon tidak ada: ${i.src}`);
if (!existsSync(join(dist, 'sw.js'))) fail('service worker sw.js tidak ada');
if (!process.exitCode) console.log(`✅ dist OK: ${refs.length} aset dirujuk, manifest & ikon lengkap, sw.js ada`);
