import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/app.css';
import App from './App';
import { FeedbackProvider } from './ui/kit';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { ensureSeeded } from './data/repo';
import { requestPersistence } from './data/db';

async function boot() {
  try {
    await ensureSeeded();
  } catch (e) {
    console.error(e);
    document.getElementById('root')!.innerHTML =
      '<div style="padding:24px;font-family:sans-serif"><h2>Penyimpanan tidak bisa dibuka</h2><p>Browser memblokir penyimpanan lokal (mode privat/incognito?). Buka di Safari/Chrome biasa.</p></div>';
    return;
  }
  requestPersistence();
  // Tunggu font utama (sudah ada di cache offline) supaya layout tidak bergeser saat font diganti (CLS).
  try {
    await Promise.race([
      Promise.all(['400', '700', '800'].map((w) => document.fonts.load(`${w} 16px "Plus Jakarta Sans Variable"`))),
      new Promise((r) => setTimeout(r, 1200)),
    ]);
  } catch { /* abaikan */ }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <FeedbackProvider>
        <App />
        <UpdatePrompt />
      </FeedbackProvider>
    </StrictMode>,
  );
}
boot();
