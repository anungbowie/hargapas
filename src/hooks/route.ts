import { useEffect, useState } from 'react';

/** Router hash sederhana: #/produk, #/produk/baru, #/produk/<id>, #/bahan, #/harga, #/pengaturan, ... */
export function parseHash(h = location.hash): string[] {
  return h.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

export function useRoute(): string[] {
  const [parts, setParts] = useState(parseHash);
  useEffect(() => {
    const on = () => setParts(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

let depth = 0;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { depth = Math.max(0, depth - 1); });

export function go(path: string, opts: { replace?: boolean } = {}) {
  const url = `#/${path}`;
  if (opts.replace) {
    history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    depth++;
    // pushState tidak memicu popstate, jadi hitungan depth akurat.
    history.pushState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

/** Kembali ke layar sebelumnya di dalam app; kalau dibuka langsung dari link, ke fallback. */
export function back(fallback = 'produk') {
  if (depth > 0) history.back();
  else go(fallback, { replace: true });
}
