import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installIntegrityMonitor } from './lib/integrity.ts';
import './index.css';

// Inside the native Android APK shell, route relative /api/* and /preview/* calls
// to the configured HTTPS backend endpoint with CORS enabled and safe retry support.
if (typeof window !== 'undefined') {
  const win = window as unknown as {
    BnxNative?: { getBackendUrl?: () => string };
    __BNX_BACKEND_URL__?: string;
    __BNX_FETCH_PATCHED__?: boolean;
  };

  if (!win.__BNX_FETCH_PATCHED__) {
    win.__BNX_FETCH_PATCHED__ = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      try {
        const rawBase =
          win.BnxNative?.getBackendUrl?.() ||
          win.__BNX_BACKEND_URL__ ||
          '';
        const base = rawBase.trim().replace(/\/+$/, '');
        const isNativeOrigin =
          window.location.hostname === 'appassets.androidplatform.net' ||
          window.location.protocol === 'file:';
        if (base && /^https?:\/\//i.test(base) && (isNativeOrigin || Boolean(win.BnxNative))) {
          const nextInit: RequestInit = {
            ...init,
            mode: init?.mode ?? 'cors',
            credentials: init?.credentials ?? 'omit',
          };
          if (typeof input === 'string' && (input.startsWith('/api/') || input.startsWith('/preview/'))) {
            return origFetch(`${base}${input}`, nextInit);
          }
          if (
            input instanceof URL &&
            input.origin === window.location.origin &&
            (input.pathname.startsWith('/api/') || input.pathname.startsWith('/preview/'))
          ) {
            return origFetch(`${base}${input.pathname}${input.search}${input.hash}`, nextInit);
          }
          if (input instanceof Request) {
            const parsed = new URL(input.url, window.location.origin);
            if (
              parsed.origin === window.location.origin &&
              (parsed.pathname.startsWith('/api/') || parsed.pathname.startsWith('/preview/'))
            ) {
              const targetUrl = `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
              return origFetch(new Request(targetUrl, input), nextInit);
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
