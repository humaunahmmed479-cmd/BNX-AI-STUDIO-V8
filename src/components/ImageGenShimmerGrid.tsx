import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ImageGenShimmerGridProps {
  aspectRatio?: '1:1' | '16:9' | '9:16';
  label?: string;
  compact?: boolean;
}

export const ImageGenShimmerGrid: React.FC<ImageGenShimmerGridProps> = ({
  aspectRatio = '1:1',
  label = 'Synthesizing high-definition image…',
  compact = false,
}) => {
  const [progress, setProgress] = useState(10);

  useEffect(() => {
    setProgress(10);
    const id = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 95) return 95;
        const step =
          prev < 40
            ? Math.floor(Math.random() * 9) + 6
            : prev < 75
            ? Math.floor(Math.random() * 6) + 3
            : Math.floor(Math.random() * 3) + 1;
        return Math.min(95, prev + step);
      });
    }, 360);
    return () => window.clearInterval(id);
  }, []);

  const aspectClass =
    aspectRatio === '16:9'
      ? 'aspect-video max-w-md'
      : aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[220px]'
      : compact
      ? 'aspect-square max-w-[260px]'
      : 'aspect-square max-w-[320px]';

  return (
    <div className="my-2 flex flex-col items-start gap-2">
      <div
        className={`bnx-dotted-shimmer-grid relative flex w-full ${aspectClass} flex-col items-center justify-center overflow-hidden rounded-2xl border border-cyan-500/45 bg-[#060B17] text-center shadow-[0_0_28px_rgba(34,211,238,0.16)]`}
      >
        {/* Radial particle pulse ring */}
        <div className="bnx-radial-pulse pointer-events-none absolute inset-0" />

        {/* Live percentage indicator */}
        <div className="relative z-10 flex flex-col items-center gap-2.5 px-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/40 bg-slate-950/90 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.3)]">
            <Sparkles className="h-5 w-5 animate-pulse" />
          </div>

          <div className="font-mono text-3xl font-black tracking-tight text-white tabular-nums sm:text-4xl">
            {progress}%
          </div>

          <div className="w-40 overflow-hidden rounded-full border border-cyan-500/30 bg-slate-900/90 p-0.5">
            <div
              className="h-1.5 rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="max-w-[220px] text-[11px] font-medium text-cyan-100/85">
            {label}
          </div>

          <span className="bnx-next-level-badge inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2.5 py-0.5 font-mono text-[9px] font-extrabold tracking-wider text-white uppercase">
            Next Level
          </span>
        </div>
      </div>
    </div>
  );
};
