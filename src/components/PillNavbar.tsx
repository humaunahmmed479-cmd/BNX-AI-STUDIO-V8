import React from 'react';
import { Code2, Film, FolderKanban, Gauge, Lock, MessageSquare, Terminal } from 'lucide-react';
import type { SpeedMode, StudioView, StudioVisibilityConfig } from '../types';
import { DEFAULT_VISIBILITY_CONFIG, SPEED_CONFIG } from '../lib/storage';

interface PillNavbarProps {
  activeView: StudioView;
  speed: SpeedMode;
  isPro: boolean;
  speedOpen: boolean;
  accentGlow?: string;
  visibility?: StudioVisibilityConfig;
  isAdmin?: boolean;
  canLinuxAi?: boolean;
  onSelectView: (view: StudioView) => void;
  onToggleSpeedMenu: () => void;
  onSelectSpeed: (speed: SpeedMode) => void;
}

export const PillNavbar: React.FC<PillNavbarProps> = ({
  activeView,
  speed,
  isPro,
  speedOpen,
  accentGlow,
  visibility = DEFAULT_VISIBILITY_CONFIG,
  isAdmin = false,
  canLinuxAi = false,
  onSelectView,
  onToggleSpeedMenu,
  onSelectSpeed,
}) => {
  const allItems: Array<{ id: StudioView; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-[18px] w-[18px]" />, visible: true },
    {
      id: 'projects',
      label: 'Projects',
      icon: <FolderKanban className="h-[18px] w-[18px]" />,
      visible: isAdmin || visibility.showProjectsTab,
    },
    {
      id: 'media',
      label: 'Media',
      icon: <Film className="h-[18px] w-[18px]" />,
      visible: isAdmin || visibility.showMediaTab,
    },
    {
      id: 'code',
      label: 'Code',
      icon: <Code2 className="h-[18px] w-[18px]" />,
      visible: isAdmin || visibility.showCodeTab,
    },
    {
      id: 'linux',
      label: 'Linux AI',
      icon: <Terminal className="h-[18px] w-[18px]" />,
      visible: Boolean(canLinuxAi),
    },
  ];
  const navItems = allItems.filter((item) => item.visible);
  const totalCols = navItems.length + 1;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-4xl px-4 pb-[max(20px,calc(env(safe-area-inset-bottom)+14px))]">
      {/* Speed Popover Tooltip */}
      {speedOpen && (
        <div className="pointer-events-auto absolute right-5 bottom-[88px] z-40 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl backdrop-blur-2xl dark:border-slate-700/80 dark:bg-slate-900/95">
          {(Object.keys(SPEED_CONFIG) as SpeedMode[]).map((mode) => {
            const cfg = SPEED_CONFIG[mode];
            const selected = speed === mode;
            const locked = cfg.pro && !isPro;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSelectSpeed(mode)}
                title={cfg.desc}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                  selected
                    ? 'bg-gradient-to-r from-orange-400 via-pink-500 to-purple-600 text-white shadow-md shadow-orange-500/25'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{cfg.label}</span>
                {locked && <Lock className="h-3 w-3 opacity-80" />}
              </button>
            );
          })}
          <div className="absolute right-8 -bottom-1.5 h-3 w-3 rotate-45 border-r border-b border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900" />
        </div>
      )}

      {/* Elevated Floating Pill Bar */}
      <nav
        aria-label="Studio Navigation"
        style={{
          gridTemplateColumns: `repeat(${totalCols}, minmax(0, 1fr))`,
          ...(accentGlow
            ? {
                boxShadow: `0 18px 42px -8px ${accentGlow}, 0 8px 24px rgba(0,0,0,0.22)`,
              }
            : {}),
        }}
        className="pointer-events-auto grid gap-1 rounded-full border border-slate-200/90 bg-white/90 p-1.5 shadow-[0_18px_44px_rgba(15,23,42,0.18)] backdrop-blur-2xl transition-shadow duration-[2000ms] dark:border-slate-700/75 dark:bg-slate-900/90"
      >
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold transition-all ${
                active
                  ? 'bg-gradient-to-r from-sky-400 via-violet-600 to-orange-500 text-white shadow-[0_8px_20px_rgba(124,58,237,0.36)]'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.icon}
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleSpeedMenu}
          className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold transition-all ${
            speedOpen
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Gauge className="h-[18px] w-[18px] text-orange-500" />
          <span className="whitespace-nowrap">Speed</span>
        </button>
      </nav>
    </div>
  );
};
