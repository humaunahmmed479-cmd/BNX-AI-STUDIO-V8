import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installIntegrityMonitor } from './lib/integrity.ts';
import './index.css';

// Inside the native Android APK shell, route relative /api/* and /preview/* calls
// to the configured HTTPS backend endpoint before any component mounts.
if (typeof window !== 'undefined') {
  const nativeBridge = (window as unknown as {
    BnxNative?: { getBackendUrl?: () => string };
    __BNX_BACKEND_URL__?: string;
    __BNX_FETCH_PATCHED__?: boolean;
  }).BnxNative;

  if ((nativeBridge || (window as unknown as { __BNX_BACKEND_URL__?: string }).__BNX_BACKEND_URL__) && !(window as unknown as { __BNX_FETCH_PATCHED__?: boolean }).__BNX_FETCH_PATCHED__) {
    (window as unknown as { __BNX_FETCH_PATCHED__?: boolean }).__BNX_FETCH_PATCHED__ = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      try {
        const rawBase =
          nativeBridge?.getBackendUrl?.() ||
          (window as unknown as { __BNX_BACKEND_URL__?: string }).__BNX_BACKEND_URL__ ||
          '';
        const base = rawBase.trim().replace(/\/+$/, '');
        if (base && /^https?:\/\//i.test(base)) {
          if (typeof input === 'string' && (input.startsWith('/api/') || input.startsWith('/preview/'))) {
            return origFetch(`${base}${input}`, init);
          }
          if (input instanceof URL && input.origin === window.location.origin && (input.pathname.startsWith('/api/') || input.pathname.startsWith('/preview/'))) {
            return origFetch(`${base}${input.pathname}${input.search}${input.hash}`, init);
          }
          if (input instanceof Request) {
            const parsed = new URL(input.url, window.location.origin);
            if (parsed.origin === window.location.origin && (parsed.pathname.startsWith('/api/') || parsed.pathname.startsWith('/preview/'))) {
              const targetUrl = `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
              return origFetch(new Request(targetUrl, input), init);
            }
          }
        }
      } catch {
        // Fall through to original fetch if URL normalization fails
      }
      return origFetch(input, init);
    };
  }
}

installIntegrityMonitor();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

