import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ImageGenShimmerGridProps {
  aspectRatio?: '1:1' | '16:9' | '9:16';
  label?: string;
  compact?: boolean;
}

export const ImageGenShimmerGrid: React.FC<ImageGenShimmerGridProps> = ({
  aspectRatio = '1:1',
  label = 'Creating image...',
  compact = false,
}) => {
  const [progress, setProgress] = useState(14);

  useEffect(() => {
    setProgress(14);
    const id = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 95) return 95;
        const step =
          prev < 45
            ? Math.floor(Math.random() * 10) + 6
            : prev < 78
            ? Math.floor(Math.random() * 6) + 3
            : Math.floor(Math.random() * 2) + 1;
        return Math.min(95, prev + step);
      });
    }, 340);
    return () => window.clearInterval(id);
  }, []);

  const aspectClass =
    aspectRatio === '16:9'
      ? 'aspect-video max-w-md'
      : aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[220px]'
      : compact
      ? 'aspect-square max-w-[260px]'
      : 'aspect-square max-w-[300px]';

  return (
    <div className="my-2 flex flex-col items-start gap-2">
      <div
        className={`bnx-dotted-shimmer-grid relative flex w-full ${aspectClass} flex-col items-center justify-center overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#060B17] text-center`}
      >
        <div className="bnx-radial-pulse pointer-events-none absolute inset-0" />
        <div className="relative z-10 flex flex-col items-center gap-2.5 px-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-slate-950/85 text-cyan-300">
            <Sparkles className="h-4 w-4 animate-pulse" />
          </div>
          <div className="font-mono text-2xl font-black tracking-tight text-white tabular-nums">
            {progress}%
          </div>
          <div className="w-36 overflow-hidden rounded-full bg-slate-800/90 p-0.5">
            <div
              className="h-1.5 rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-xs font-medium text-cyan-100/90">{label}</div>
        </div>
      </div>
    </div>
  );
};
