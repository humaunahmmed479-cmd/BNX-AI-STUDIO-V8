import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ImageAttachment } from '../types';

interface CallSessionOverlayProps {
  open: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  speakerMuted: boolean;
  interimSpeech: string;
  canScreenShare: boolean;
  canVoiceControls: boolean;
  busy: boolean;
  onClose: () => void;
  onToggleMic: () => void;
  onToggleSpeakerMute: () => void;
  onStopSpeaking: () => void;
  onCaptureFrameToChat: (attachment: ImageAttachment, promptText: string) => void;
  onNotify: (msg: string) => void;
}

interface BnxScreenBridge {
  captureScreenFrame?: () => string;
}

export const CallSessionOverlay: React.FC<CallSessionOverlayProps> = ({
  open,
  isListening,
  isSpeaking,
  speakerMuted,
  interimSpeech,
  canScreenShare,
  canVoiceControls,
  busy,
  onClose,
  onToggleMic,
  onToggleSpeakerMute,
  onStopSpeaking,
  onCaptureFrameToChat,
  onNotify,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameUploadRef = useRef<HTMLInputElement | null>(null);
  const [screenMode, setScreenMode] = useState<'off' | 'live_stream' | 'snapshot_mode'>('off');
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string>('');
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const screenActive = screenMode !== 'off';

  const stopScreenStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.onended = null;
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScreenMode('off');
    setSnapshotDataUrl('');
    setStatusHint(null);
  }, []);

  useEffect(() => {
    if (!open) {
      stopScreenStream();
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, stopScreenStream]);

  useEffect(() => {
    return () => {
      stopScreenStream();
    };
  }, [stopScreenStream]);

  const buildViewportSnapshotDataUrl = useCallback((): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 608;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#091124');
    grad.addColorStop(1, '#101d3b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 26px sans-serif';
    ctx.fillText('BNX AI STUDIO · Active Viewport Frame', 52, 76);

    const activeHeading =
      document.querySelector('main h1, main h2, header')?.textContent?.trim() || 'BNX AI Studio';
    const bodyLines = (document.querySelector('main')?.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 420);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`Context: ${activeHeading.slice(0, 72)}`, 52, 122);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 16px monospace';
    const words = bodyLines.split(' ');
    let line = '';
    let y = 170;
    for (const w of words) {
      const test = `${line}${w} `;
      if (test.length > 74) {
        ctx.fillText(line.trim(), 52, y);
        y += 28;
        line = `${w} `;
        if (y > canvas.height - 80) break;
      } else {
        line = test;
      }
    }
    if (line.trim() && y <= canvas.height - 60) {
      ctx.fillText(line.trim(), 52, y);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '500 14px monospace';
    ctx.fillText(`Captured ${new Date().toLocaleTimeString()} · Viewport ${window.innerWidth}x${window.innerHeight}`, 52, canvas.height - 44);
    return canvas.toDataURL('image/jpeg', 0.88);
  }, []);

  const activateSnapshotFallback = useCallback(
    (reason: string) => {
      const nativeBridge = (window as unknown as { BnxNative?: BnxScreenBridge }).BnxNative;
      let frameUrl = '';
      if (nativeBridge?.captureScreenFrame) {
        try {
          const nativeFrame = nativeBridge.captureScreenFrame();
          if (nativeFrame && nativeFrame.startsWith('data:image/')) {
            frameUrl = nativeFrame;
          }
        } catch {
          // ignore and use viewport snapshot
        }
      }
      if (!frameUrl) {
        frameUrl = buildViewportSnapshotDataUrl();
      }
      setSnapshotDataUrl(frameUrl);
      setScreenMode('snapshot_mode');
      setStatusHint(reason);
    },
    [buildViewportSnapshotDataUrl]
  );

  const handleToggleScreenShare = async () => {
    if (!canScreenShare) {
      onNotify('অ্যাডমিন স্ক্রিন শেয়ার অপশনটি বন্ধ রেখেছেন।');
      return;
    }
    if (screenActive) {
      stopScreenStream();
      onNotify('স্ক্রিন শেয়ার বন্ধ হয়েছে।');
      return;
    }
    setStatusHint(null);

    const nativeBridge = (window as unknown as { BnxNative?: BnxScreenBridge }).BnxNative;
    if (nativeBridge?.captureScreenFrame) {
      activateSnapshotFallback('Android Native Screen Bridge চালু হয়েছে — Refresh Frame বা Ask Screen চাপুন।');
      onNotify('নেটিভ স্ক্রিন ফ্রেম ক্যাপচার চালু হয়েছে!');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      activateSnapshotFallback('Live Viewport & Screenshot Capture মোড চালু আছে — Ask Screen বা ছবি আপলোড ব্যবহার করুন।');
      onNotify('লাইভ ফ্রেম ক্যাপচার মোড চালু হয়েছে!');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopScreenStream();
          onNotify('স্ক্রিন শেয়ার শেষ হয়েছে।');
        };
      }
      setScreenMode('live_stream');
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      }, 40);
      onNotify('লাইভ স্ক্রিন শেয়ার চালু হয়েছে! "Ask Screen" চাপলে স্ক্রিনটি AI-কে পাঠানো যাবে।');
    } catch {
      activateSnapshotFallback('ব্রাউজার স্যান্ডবক্সের বদলে Hybrid Viewport / Screenshot Capture মোড চালু হয়েছে।');
      onNotify('Hybrid Frame Capture মোড চালু হয়েছে — স্ক্রিনশট আপলোড বা Ask Screen ব্যবহার করুন।');
    }
  };

  const handleCaptureScreenToChat = () => {
    if (screenMode === 'live_stream') {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        onNotify('স্ক্রিন ফ্রেম প্রস্তুত হচ্ছে — কয়েক সেকেন্ড পর আবার চেষ্টা করুন।');
        return;
      }
      const canvas = document.createElement('canvas');
      const maxW = 1280;
      const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const base64 = dataUrl.split(',')[1] || '';
      if (!base64) return;
      onCaptureFrameToChat(
        {
          id: `screen-${Date.now()}`,
          name: `screen-capture-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.jpg`,
          mimeType: 'image/jpeg',
          dataUrl,
          base64,
        },
        interimSpeech.trim() ||
          'আমার শেয়ার করা এই স্ক্রিনটি দেখে বিস্তারিত বুঝিয়ে বলো এবং কোনো সমস্যা থাকলে সমাধান দাও।'
      );
      return;
    }

    if (screenMode === 'snapshot_mode') {
      const dataUrl = snapshotDataUrl || buildViewportSnapshotDataUrl();
      const base64 = dataUrl.split(',')[1] || '';
      if (!base64) return;
      onCaptureFrameToChat(
        {
          id: `screen-snap-${Date.now()}`,
          name: `screen-frame-${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
          dataUrl,
          base64,
        },
        interimSpeech.trim() ||
          'আমার শেয়ার করা এই স্ক্রিন ফ্রেমটি বিশ্লেষণ করে সমাধান বা ব্যাখ্যা দাও।'
      );
      return;
    }

    onNotify('আগে Share Screen চাপুন।');
  };

  const handleFrameFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSnapshotDataUrl(reader.result);
        setScreenMode('snapshot_mode');
        setStatusHint(`স্ক্রিনশট লোড হয়েছে: ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[99999] mx-auto w-full max-w-4xl px-3 sm:px-6">
      <div className="pointer-events-auto overflow-hidden rounded-2xl border border-indigo-500/35 bg-[#0b1224]/95 text-white shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                isListening
                  ? 'bg-emerald-400 animate-pulse'
                  : isSpeaking
                  ? 'bg-sky-400 animate-pulse'
                  : 'bg-indigo-400'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Radio className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span>BNX Live Call &amp; Screen Session</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {mins}:{secs}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-300">
                {isListening
                  ? interimSpeech
                    ? `শুনছি: "${interimSpeech}"`
                    : 'মাইক্রোফোন অ্যাক্টিভ — কথা বলুন (স্বয়ংক্রিয়ভাবে চালু থাকবে)...'
                  : isSpeaking
                  ? 'AI স্পিকার দিয়ে উত্তর শোনাচ্ছে...'
                  : screenActive
                  ? 'স্ক্রিন ফ্রেম প্রস্তুত — AI-কে জিজ্ঞাসা করতে Ask Screen চাপুন'
                  : 'ভয়েস কল বা স্ক্রিন শেয়ার নিয়ন্ত্রণ করুন'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canVoiceControls && (
              <>
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    isListening
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                  title={isListening ? 'মাইক্রোফোন মিউট করুন' : 'মাইক্রোফোন চালু করুন'}
                >
                  {isListening ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  <span>{isListening ? 'Mic On' : 'Mic Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={isSpeaking ? onStopSpeaking : onToggleSpeakerMute}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    speakerMuted
                      ? 'border border-amber-400/30 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                      : isSpeaking
                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                  title={isSpeaking ? 'স্পিকার থামান' : speakerMuted ? 'স্পিকার আনমিউট করুন' : 'স্পিকার মিউট করুন'}
                >
                  {speakerMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{isSpeaking ? 'Stop TTS' : speakerMuted ? 'Muted' : 'Speaker'}</span>
                </button>
              </>
            )}

            {canScreenShare && (
              <button
                type="button"
                onClick={handleToggleScreenShare}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                  screenActive
                    ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {screenActive ? <Monitor className="h-3.5 w-3.5" /> : <MonitorOff className="h-3.5 w-3.5" />}
                <span>{screenActive ? 'Stop Share' : 'Share Screen'}</span>
              </button>
            )}

            {screenActive && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCaptureScreenToChat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Ask Screen</span>
                <Send className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopScreenStream();
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
              title="কল সেশন শেষ করুন"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>

        {statusHint && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-cyan-500/10 px-3.5 py-1.5 text-[11px] text-cyan-200">
            <span>{statusHint}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => activateSnapshotFallback('লাইভ ভিউপোর্ট ফ্রেম রিফ্রেশ হয়েছে।')}
                className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                Refresh Frame
              </button>
              <button
                type="button"
                onClick={() => frameUploadRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
              >
                <ImagePlus className="h-3 w-3" />
                Load Screenshot
              </button>
            </div>
          </div>
        )}

        {screenMode === 'live_stream' && (
          <div className="relative flex items-center justify-center bg-black/70 p-2.5">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`w-full rounded-xl border border-white/10 bg-black object-contain transition-all ${
                expandedPreview ? 'max-h-72' : 'max-h-36'
              }`}
            />
            <button
              type="button"
              onClick={() => setExpandedPreview((p) => !p)}
              className="absolute top-4 right-4 rounded-lg border border-white/15 bg-black/70 p-1.5 text-slate-200 hover:bg-black"
              title={expandedPreview ? 'ছোট করুন' : 'বড় প্রিভিউ'}
            >
              {expandedPreview ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}

        {screenMode === 'snapshot_mode' && snapshotDataUrl && (
          <div className="relative flex items-center justify-center bg-black/70 p-2.5">
            <img
              src={snapshotDataUrl}
              alt="Screen frame"
              className={`w-full rounded-xl border border-white/10 bg-black object-contain transition-all ${
                expandedPreview ? 'max-h-72' : 'max-h-36'
              }`}
            />
            <button
              type="button"
              onClick={() => setExpandedPreview((p) => !p)}
              className="absolute top-4 right-4 rounded-lg border border-white/15 bg-black/70 p-1.5 text-slate-200 hover:bg-black"
              title={expandedPreview ? 'ছোট করুন' : 'বড় প্রিভিউ'}
            >
              {expandedPreview ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}

        <input
          ref={frameUploadRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFrameFilePick}
        />
      </div>
    </div>
  );
};
