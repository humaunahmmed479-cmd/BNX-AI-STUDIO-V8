import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
  AlertTriangle,
  Maximize2,
  Minimize2,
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
  const [screenActive, setScreenActive] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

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
    setScreenActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopScreenStream();
      setElapsedSec(0);
      setScreenError(null);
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
    setScreenError(null);
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      const msg =
        'এই ব্রাউজার বা ওয়েবভিউয়ে live screen capture সাপোর্ট নেই (HTTPS/ডেস্কটপ ব্রাউজার অথবা নেটিভ APK প্রয়োজন)।';
      setScreenError(msg);
      onNotify(msg);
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
      setScreenActive(true);
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      }, 40);
      onNotify('লাইভ স্ক্রিন শেয়ার চালু হয়েছে! "Ask Screen" চাপলে স্ক্রিনটি AI-কে পাঠানো যাবে।');
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      const errMsg = err instanceof Error ? err.message : String(err);
      let friendly = 'স্ক্রিন শেয়ার চালু করা যায়নি।';
      if (errName === 'NotAllowedError') {
        friendly =
          'স্ক্রিন শেয়ার পারমিশন বাতিল হয়েছে অথবা প্রিভিউ iframe স্যান্ডবক্সে ব্লক আছে। নতুন ট্যাবে খুলে বা অনুমতি দিয়ে চেষ্টা করুন।';
      } else if (errName === 'SecurityError' || /sandbox|display-capture|permission/i.test(errMsg)) {
        friendly = 'এমবেডেড ফ্রেম সিকিউরিটি পলিসিতে স্ক্রিন শেয়ার সীমাবদ্ধ — পূর্ণ উইন্ডোতে খুলুন অথবা স্ক্রিনশট আপলোড করুন।';
      } else if (errName === 'NotFoundError') {
        friendly = 'কোনো শেয়ারযোগ্য স্ক্রিন বা উইন্ডো পাওয়া যায়নি।';
      }
      setScreenError(friendly);
      onNotify(friendly);
    }
  };

  const handleCaptureScreenToChat = () => {
    const video = videoRef.current;
    if (!video || !screenActive || video.videoWidth === 0 || video.videoHeight === 0) {
      onNotify('স্ক্রিন ফ্রেম প্রস্তুত নয় — আগে Screen Share চালু করুন।');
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
    const attachment: ImageAttachment = {
      id: `screen-${Date.now()}`,
      name: `screen-capture-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.jpg`,
      mimeType: 'image/jpeg',
      dataUrl,
      base64,
    };
    const promptText =
      interimSpeech.trim() ||
      'আমার শেয়ার করা এই স্ক্রিনটি দেখে বিস্তারিত বুঝিয়ে বলো এবং কোনো সমস্যা থাকলে সমাধান দাও।';
    onCaptureFrameToChat(attachment, promptText);
  };

  if (!open) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="mx-auto w-full max-w-4xl px-3 sm:px-6 pt-2">
      <div className="rounded-2xl border border-indigo-500/30 bg-[#0b1224]/95 backdrop-blur-xl shadow-2xl overflow-hidden text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                isListening ? 'bg-emerald-400 animate-pulse' : isSpeaking ? 'bg-sky-400 animate-pulse' : 'bg-indigo-400'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Radio className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>BNX Live Call & Screen Session</span>
                <span className="font-mono text-[11px] text-slate-400">{mins}:{secs}</span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                {isListening
                  ? interimSpeech
                    ? `শুনছি: "${interimSpeech}"`
                    : 'মাইক্রোফোন অ্যাক্টিভ — কথা বলুন (স্বয়ংক্রিয়ভাবে চালু থাকবে)...'
                  : isSpeaking
                    ? 'AI স্পিকার দিয়ে উত্তর শোনাচ্ছে...'
                    : screenActive
                      ? 'স্ক্রিন শেয়ার চালু আছে — AI-কে জিজ্ঞাসা করতে Capture চাপুন'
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
                  {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{isListening ? 'Mic On' : 'Mic Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={isSpeaking ? onStopSpeaking : onToggleSpeakerMute}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    speakerMuted
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30 hover:bg-amber-500/30'
                      : isSpeaking
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                  title={isSpeaking ? 'স্পিকার থামান' : speakerMuted ? 'স্পিকার আনমিউট করুন' : 'স্পিকার মিউট করুন'}
                >
                  {speakerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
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
                {screenActive ? <Monitor className="w-3.5 h-3.5" /> : <MonitorOff className="w-3.5 h-3.5" />}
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
                <Camera className="w-3.5 h-3.5" />
                <span>Ask Screen</span>
                <Send className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopScreenStream();
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 transition"
              title="কল সেশন শেষ করুন"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>

        {screenError && (
          <div className="flex items-start gap-2 bg-amber-500/15 border-b border-amber-400/20 px-3.5 py-2 text-[11px] text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>{screenError}</span>
          </div>
        )}

        {screenActive && (
          <div className="relative bg-black/70 p-2.5 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`w-full rounded-xl object-contain bg-black border border-white/10 transition-all ${
                expandedPreview ? 'max-h-72' : 'max-h-36'
              }`}
            />
            <button
              type="button"
              onClick={() => setExpandedPreview((p) => !p)}
              className="absolute top-4 right-4 rounded-lg bg-black/70 p-1.5 text-slate-200 hover:bg-black border border-white/15"
              title={expandedPreview ? 'ছোট করুন' : 'বড় প্রিভিউ'}
            >
              {expandedPreview ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
