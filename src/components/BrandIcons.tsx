import React from 'react';

interface IconProps {
  className?: string;
}

export const YouTubeVectorIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
      fill="#FF0000"
    />
    <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#FFFFFF" />
  </svg>
);

export const TikTokVectorIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .595.043.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"
      fill="url(#bnxTiktokGrad)"
    />
    <defs>
      <linearGradient id="bnxTiktokGrad" x1="3" y1="2" x2="21" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#25F4EE" />
        <stop offset="50%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FE2C55" />
      </linearGradient>
    </defs>
  </svg>
);

export const TelegramVectorIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#26A5E4" />
    <path
      d="M16.95 7.45 6.35 11.54c-.72.29-.71.7-.13.88l2.72.85 6.3-3.97c.3-.18.57-.08.35.12l-5.1 4.6-.2 2.91c.29 0 .41-.13.57-.28l1.37-1.33 2.85 2.11c.52.29.9.14 1.03-.49l1.87-8.82c.19-.77-.29-1.12-.98-.67z"
      fill="#FFFFFF"
    />
  </svg>
);

export const SupportHeadsetIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="bnxHeadsetGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#22D3EE" />
        <stop offset="100%" stopColor="#A855F7" />
      </linearGradient>
    </defs>
    <path
      d="M4 13v-1a8 8 0 0 1 16 0v1"
      stroke="url(#bnxHeadsetGrad)"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <rect x="2.5" y="12" width="3.75" height="6.25" rx="1.75" fill="url(#bnxHeadsetGrad)" />
    <rect x="17.75" y="12" width="3.75" height="6.25" rx="1.75" fill="url(#bnxHeadsetGrad)" />
    <path
      d="M20 17.5v1a2.5 2.5 0 0 1-2.5 2.5H13"
      stroke="url(#bnxHeadsetGrad)"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <circle cx="12" cy="21" r="1.4" fill="#22D3EE" />
  </svg>
);
