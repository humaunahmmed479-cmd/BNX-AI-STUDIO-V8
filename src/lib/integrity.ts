declare const __BNX_BUILD_SEAL__: string | undefined;

export interface IntegrityStatus {
  ok: boolean;
  reason?: string;
  fingerprint: string;
  checkedAt: number;
}

const EXPECTED_TITLE_MARKERS = ['BNX AI STUDIO', 'BNX AI'];
const EXPECTED_SEAL_FORMAT = /^BNX_[A-Z0-9]{12,64}$/;

let cachedIntegrity: IntegrityStatus = {
  ok: true,
  fingerprint: 'BNX_SEAL_PENDING',
  checkedAt: Date.now(),
};

let adminBypassActive = false;
const listeners = new Set<(status: IntegrityStatus) => void>();
let monitorInstalled = false;

function computeSignature(raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i % 17);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  const partB = (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `BNX_${partA}${partB}`;
}

function notifyAll() {
  for (const cb of listeners) {
    try {
      cb(cachedIntegrity);
    } catch {
      // ignore listener errors
    }
  }
}

export function isIntegrityAdminBypassActive(): boolean {
  return adminBypassActive;
}

export function setIntegrityAdminBypass(enabled: boolean): IntegrityStatus {
  adminBypassActive = Boolean(enabled);
  if (adminBypassActive) {
    cachedIntegrity = {
      ok: true,
      fingerprint: 'ADMIN_BYPASS_ACTIVE',
      checkedAt: Date.now(),
    };
    notifyAll();
    return cachedIntegrity;
  }
  return verifyAppIntegrity();
}

export function verifyAppIntegrity(): IntegrityStatus {
  if (adminBypassActive) {
    cachedIntegrity = {
      ok: true,
      fingerprint: 'ADMIN_BYPASS_ACTIVE',
      checkedAt: Date.now(),
    };
    return cachedIntegrity;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return cachedIntegrity;
  }

  const seal =
    typeof __BNX_BUILD_SEAL__ === 'string' && __BNX_BUILD_SEAL__.length > 0
      ? __BNX_BUILD_SEAL__
      : computeSignature('BNX_AI_STUDIO_FALLBACK');

  if (!EXPECTED_SEAL_FORMAT.test(seal)) {
    cachedIntegrity = {
      ok: false,
      reason: 'Build integrity seal mismatch detected.',
      fingerprint: 'INVALID_SEAL',
      checkedAt: Date.now(),
    };
    notifyAll();
    return cachedIntegrity;
  }

  const rootEl = document.getElementById('root');
  if (!rootEl) {
    cachedIntegrity = {
      ok: false,
      reason: 'Protected #root mount missing — DOM tampering detected.',
      fingerprint: seal,
      checkedAt: Date.now(),
    };
    notifyAll();
    return cachedIntegrity;
  }

  const title = (document.title || '').trim();
  const hasBrandMarker = EXPECTED_TITLE_MARKERS.some((m) => title.toUpperCase().includes(m));
  if (!hasBrandMarker) {
    cachedIntegrity = {
      ok: false,
      reason: 'Application branding signature altered.',
      fingerprint: seal,
      checkedAt: Date.now(),
    };
    notifyAll();
    return cachedIntegrity;
  }

  // Detect unauthorized injected remote scripts outside trusted origins
  const scripts = Array.from(document.querySelectorAll('script[src]'));
  const currentOrigin = window.location.origin;
  const suspiciousScript = scripts.find((s) => {
    const src = (s.getAttribute('src') || '').trim();
    if (!src || src.startsWith('/') || src.startsWith('./') || src.startsWith(currentOrigin)) {
      return false;
    }
    return !(
      src.startsWith('https://accounts.google.com/') ||
      src.startsWith('https://apis.google.com/') ||
      src.startsWith('https://www.gstatic.com/')
    );
  });

  if (suspiciousScript) {
    cachedIntegrity = {
      ok: false,
      reason: 'Unauthorized external script injection detected.',
      fingerprint: seal,
      checkedAt: Date.now(),
    };
    notifyAll();
    return cachedIntegrity;
  }

  cachedIntegrity = {
    ok: true,
    fingerprint: seal,
    checkedAt: Date.now(),
  };
  return cachedIntegrity;
}

export function installIntegrityMonitor(): () => void {
  const initial = verifyAppIntegrity();
  if (typeof window === 'undefined' || typeof document === 'undefined' || monitorInstalled) {
    return () => undefined;
  }
  monitorInstalled = true;

  // Bind a non-writable seal marker onto window for runtime verification
  try {
    Object.defineProperty(window, '__BNX_INTEGRITY_SEAL__', {
      value: initial.fingerprint,
      writable: false,
      configurable: false,
      enumerable: false,
    });
  } catch {
    // ignore if already sealed
  }

  const observer = new MutationObserver((mutations) => {
    if (adminBypassActive) return;
    for (const m of mutations) {
      for (const node of Array.from(m.addedNodes)) {
        if (node instanceof HTMLScriptElement && node.src) {
          const check = verifyAppIntegrity();
          if (!check.ok) return;
        }
      }
      if (m.target === document.head || m.target === document.querySelector('title')) {
        const check = verifyAppIntegrity();
        if (!check.ok) return;
      }
    }
  });

  try {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  } catch {
    // ignore observer attachment failures
  }

  const timer = window.setInterval(() => {
    if (adminBypassActive) return;
    verifyAppIntegrity();
  }, 15000);

  return () => {
    monitorInstalled = false;
    window.clearInterval(timer);
    observer.disconnect();
  };
}

export function getCachedIntegrityStatus(): IntegrityStatus {
  if (adminBypassActive) {
    return {
      ok: true,
      fingerprint: 'ADMIN_BYPASS_ACTIVE',
      checkedAt: Date.now(),
    };
  }
  return cachedIntegrity;
}

export function subscribeIntegrityStatus(cb: (status: IntegrityStatus) => void): () => void {
  listeners.add(cb);
  cb(getCachedIntegrityStatus());
  return () => {
    listeners.delete(cb);
  };
}
