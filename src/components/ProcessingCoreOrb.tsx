import React from 'react';
import type { ThinkAnimation } from '../types';

export const BnxBrandAtom: React.FC<{ size?: number; className?: string }> = ({
  size = 54,
  className = '',
}) => (
  <svg
    viewBox="0 0 80 80"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="bnxAtomGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#22D3EE" />
        <stop offset="50%" stopColor="#818CF8" />
        <stop offset="100%" stopColor="#EC4899" />
      </linearGradient>
      <radialGradient id="bnxCoreGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="45%" stopColor="#67E8F9" />
        <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse
      cx="40"
      cy="40"
      rx="33"
      ry="13"
      fill="none"
      stroke="url(#bnxAtomGrad)"
      strokeWidth="2"
      transform="rotate(32 40 40)"
      opacity="0.9"
    />
    <ellipse
      cx="40"
      cy="40"
      rx="33"
      ry="13"
      fill="none"
      stroke="url(#bnxAtomGrad)"
      strokeWidth="2"
      transform="rotate(-32 40 40)"
      opacity="0.9"
    />
    <ellipse
      cx="40"
      cy="40"
      rx="33"
      ry="11"
      fill="none"
      stroke="#67E8F9"
      strokeWidth="1.2"
      transform="rotate(90 40 40)"
      opacity="0.45"
    />
    <polygon
      points="40,21 56,30 56,50 40,59 24,50 24,30"
      fill="rgba(56,189,248,0.18)"
      stroke="url(#bnxAtomGrad)"
      strokeWidth="2.2"
    />
    <polygon
      points="40,27 50,33 50,47 40,53 30,47 30,33"
      fill="rgba(168,85,247,0.22)"
      stroke="#E0F2FE"
      strokeWidth="1"
      opacity="0.85"
    />
    <circle cx="40" cy="40" r="8" fill="url(#bnxCoreGlow)" />
    <circle cx="40" cy="40" r="3.5" fill="#FFFFFF" />
  </svg>
);

export const ProcessingCoreOrb: React.FC<{
  size?: number;
  variant?: ThinkAnimation;
  label?: string;
}> = ({ size = 56, variant = 'orb', label }) => {
  if (variant === 'pulse') {
    return (
      <div className="flex items-center gap-3">
        <div className="relative flex h-10 w-10 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-cyan-400/25 animate-ping" />
          <span className="h-5 w-5 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-400 to-pink-500 animate-pulse-core shadow-lg shadow-cyan-500/40" />
        </div>
        {label && (
          <span className="text-xs font-semibold bg-gradient-to-r from-cyan-400 via-violet-400 to-pink-400 bg-clip-text text-transparent">
            {label}
          </span>
        )}
      </div>
    );
  }

  if (variant === 'wave') {
    return (
      <div className="flex items-center gap-3">
        <div className="flex h-8 items-center gap-1 px-1" aria-hidden="true">
          <span className="h-6 w-1 rounded-full bg-cyan-400 animate-wave-1" />
          <span className="h-6 w-1 rounded-full bg-sky-400 animate-wave-2" />
          <span className="h-6 w-1 rounded-full bg-indigo-400 animate-wave-3" />
          <span className="h-6 w-1 rounded-full bg-violet-400 animate-wave-4" />
          <span className="h-6 w-1 rounded-full bg-pink-400 animate-wave-5" />
        </div>
        {label && (
          <span className="text-xs font-semibold bg-gradient-to-r from-cyan-400 via-violet-400 to-pink-400 bg-clip-text text-transparent">
            {label}
          </span>
        )}
      </div>
    );
  }

  if (variant === 'dots') {
    return (
      <div className="flex items-center gap-3">
        <div className="flex h-7 items-center gap-1.5 px-1" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-cyan-400 animate-bounce [animation-delay:0ms]" />
          <span className="h-2 w-2 rounded-full bg-violet-400 animate-bounce [animation-delay:140ms]" />
          <span className="h-2 w-2 rounded-full bg-pink-400 animate-bounce [animation-delay:280ms]" />
        </div>
        {label && (
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3.5">
      <div
        className="relative flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {/* Outer dashed orbital halo */}
        <div
          className="absolute inset-[-4px] rounded-full border border-dashed border-cyan-400/45 animate-spin-slow"
        />
        {/* Primary dual-gradient orbital ring */}
        <div
          className="absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-400 border-r-violet-400 animate-spin-fast"
        />
        {/* Counter-rotating magenta/sky inner ring */}
        <div
          className="absolute inset-[14%] rounded-full border-2 border-transparent border-b-pink-500 border-l-sky-400 animate-spin-reverse"
        />
        {/* Horizontal wave ellipse */}
        <div
          className="absolute inset-x-[-10%] top-[34%] bottom-[34%] rounded-full border border-cyan-300/40"
        />
        {/* Plasma core */}
        <div
          className="h-[38%] w-[38%] rounded-full bg-gradient-to-tr from-white via-cyan-300 to-purple-500 shadow-[0_0_20px_rgba(34,211,238,0.85),0_0_32px_rgba(192,132,252,0.75)] animate-pulse-core"
        />
      </div>
      {label && (
        <span className="text-sm font-semibold bg-gradient-to-r from-cyan-400 via-violet-400 to-pink-400 bg-clip-text text-transparent animate-shimmer">
          {label}
        </span>
      )}
    </div>
  );
};
