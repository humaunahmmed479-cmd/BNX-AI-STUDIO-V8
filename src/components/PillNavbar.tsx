import React from 'react';
import {
  Code2,
  Film,
  FolderKanban,
  Gauge,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Terminal,
} from 'lucide-react';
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
  showVoiceOrb?: boolean;
  isListening?: boolean;
  liveVoiceActive?: boolean;
  onToggleVoiceMode?: () => void;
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
  showVoiceOrb = true,
  isListening = false,
  liveVoiceActive = false,
  onToggleVoiceMode,
  onSelectView,
  onToggleSpeedMenu,
  onSelectSpeed,
}) => {
  const leftCandidates: Array<{ id: StudioView; label: string; icon: React.ReactNode; visible: boolean }> = [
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
  ];
  const leftItems = leftCandidates.filter((item) => item.visible);

  const rightCandidates: Array<{ id: StudioView; label: string; icon: React.ReactNode; visible: boolean }> = [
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
  const rightItems = rightCandidates.filter((item) => item.visible);

  const renderNavBtn = (item: { id: StudioView; label: string; icon: React.ReactNode }) => {
    const active = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectView(item.id)}
        className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-bold transition-all sm:text-[11px] ${
          active
            ? 'bg-gradient-to-r from-sky-400 via-violet-600 to-orange-500 text-white shadow-[0_8px_20px_rgba(124,58,237,0.36)]'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        {item.icon}
        <span className="truncate whitespace-nowrap">{item.label}</span>
      </button>
    );
  };

  const totalCols = leftItems.length + (showVoiceOrb ? 1 : 0) + rightItems.length + 1;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-4xl px-3 pb-[max(18px,calc(env(safe-area-inset-bottom)+12px))] sm:px-4">
      {/* Speed Popover Tooltip */}
      {speedOpen && (
        <div className="pointer-events-auto absolute right-5 bottom-[92px] z-40 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl backdrop-blur-2xl dark:border-slate-700/80 dark:bg-slate-900/95">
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

      {/* Elevated Floating Pill Bar with Centered Glowing Cyberpunk Microphone Strictly Between Media & Code */}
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
        className="pointer-events-auto relative grid items-center gap-0.5 overflow-visible rounded-full border border-slate-200/90 bg-white/92 p-1.5 shadow-[0_18px_44px_rgba(15,23,42,0.18)] backdrop-blur-2xl transition-shadow duration-[2000ms] dark:border-slate-700/75 dark:bg-slate-900/92 sm:gap-1"
      >
        {leftItems.map(renderNavBtn)}

        {showVoiceOrb && (
          <div className="relative flex items-center justify-center">
            <button
              type="button"
              onClick={onToggleVoiceMode}
              title={
                isListening || liveVoiceActive
                  ? 'Live Voice Mode বন্ধ করুন (Bangla + English)'
                  : 'Tap for Live Bilingual Voice Mode (Bangla & English)'
              }
              aria-label={isListening || liveVoiceActive ? 'Stop Live Voice Mode' : 'Start Live Voice Mode'}
              className={`relative -mt-4 flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-cyan-300/85 text-white transition active:scale-95 sm:h-[58px] sm:w-[58px] ${
                isListening || liveVoiceActive ? 'bnx-nav-mic-orb-active' : 'bnx-nav-mic-orb'
              }`}
            >
              <span
                aria-hidden="true"
                className="bnx-mic-ring pointer-events-none absolute inset-[-5px] rounded-full border border-dashed border-cyan-300/75"
              />
              {isListening ? (
                <MicOff className="relative z-10 h-5 w-5 drop-shadow-[0_0_10px_rgba(255,255,255,0.95)]" />
              ) : (
                <Mic className="relative z-10 h-5 w-5 drop-shadow-[0_0_10px_rgba(0,245,255,0.95)]" />
              )}
            </button>
          </div>
        )}

        {rightItems.map(renderNavBtn)}

        <button
          type="button"
          onClick={onToggleSpeedMenu}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-bold transition-all sm:text-[11px] ${
            speedOpen
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Gauge className="h-[18px] w-[18px] text-orange-500" />
          <span className="truncate whitespace-nowrap">Speed</span>
        </button>
      </nav>
    </div>
  );
};
