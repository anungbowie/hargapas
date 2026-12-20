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
