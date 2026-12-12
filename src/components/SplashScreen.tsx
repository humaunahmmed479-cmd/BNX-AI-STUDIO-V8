import React from 'react';
import { ProcessingCoreOrb } from './ProcessingCoreOrb';

interface SplashScreenProps {
  onDone: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onDone }) => {
  return (
    <div
      onClick={onDone}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onDone();
      }}
      className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#060913] px-6 text-white bg-circuit-grid"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(56, 189, 248, 0.18), rgba(129, 140, 248, 0.1) 38%, transparent 70%)',
        }}
      />
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative mb-5 flex items-center justify-center animate-float-orb">
          <ProcessingCoreOrb size={132} variant="orb" />
          <img
            src="/app-icon.jpg"
            alt="BNX AI STUDIO"
            className="absolute h-16 w-16 rounded-2xl border border-cyan-300/60 object-cover shadow-lg shadow-cyan-500/30"
          />
        </div>
        <h1 className="font-display text-4xl font-black tracking-[0.22em] bg-gradient-to-r from-cyan-300 via-indigo-300 to-pink-400 bg-clip-text text-transparent">
          BNX
        </h1>
        <p className="mt-1.5 text-xs font-semibold tracking-[0.28em] text-slate-400 uppercase">
          AI Studio Pro
        </p>
        <div className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 animate-shimmer" />
        </div>
      </div>
    </div>
  );
};
