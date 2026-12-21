const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  '10minutemail.com',
  '10minutemail.net',
  '10minutemail.org',
  'guerrillamail.com',
  'guerrillamail.org',
  'guerrillamail.net',
  'guerrillamail.biz',
  'sharklasers.com',
  'grr.la',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'trashmail.net',
  'getnada.com',
  'nada.email',
  'dispostable.com',
  'fakeinbox.com',
  'mintemail.com',
  'maildrop.cc',
  'throwawaymail.com',
  'mohmal.com',
  'emailondeck.com',
  'burnermail.io',
  'tempail.com',
  'tempr.email',
  'spamgourmet.com',
  'mailcatch.com',
  'mytemp.email',
  'moakt.com',
  'crazymailing.com',
  'dropmail.me',
  'inboxkitten.com',
  'mailnesia.com',
  '33mail.com',
  'tempinbox.com',
  'incognitomail.org',
  'harakirimail.com',
  'jetable.org',
  'tmpmail.org',
  'tmpmail.net',
]);

export function isDisposableEmail(email: string): boolean {
  const clean = String(email || '').trim().toLowerCase();
  const atIdx = clean.lastIndexOf('@');
  if (atIdx < 1) return false;
  const domain = clean.slice(atIdx + 1);
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) return true;
  for (const blocked of DISPOSABLE_EMAIL_DOMAINS) {
    if (domain.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const firstChar = local.slice(0, 1);
  return `${firstChar}***@${domain}`;
}

export async function sha256HexClient(text: string): Promise<string> {
  const clean = String(text || '').trim().toLowerCase();
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(clean);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic non-cryptographic fallback only if SubtleCrypto is unavailable
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fallback_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function isEmailLockActive(lockedUntilIso?: string): boolean {
  if (!lockedUntilIso) return false;
  const ts = Date.parse(lockedUntilIso);
  if (!Number.isFinite(ts)) return false;
  return ts > Date.now();
}

export function formatRemainingLockHours(lockedUntilIso?: string): string {
  if (!lockedUntilIso) return '';
  const ts = Date.parse(lockedUntilIso);
  if (!Number.isFinite(ts) || ts <= Date.now()) return '';
  const diffMs = ts - Date.now();
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.max(1, Math.ceil((diffMs % 3_600_000) / 60_000));
  if (hours > 0) return `${hours} ঘণ্টা ${mins} মিনিট`;
  return `${mins} মিনিট`;
}
