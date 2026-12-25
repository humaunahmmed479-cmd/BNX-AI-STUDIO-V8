import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  Film,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Music2,
  Play,
  Scissors,
  Share2,
  ShieldAlert,
  Sliders,
  Sparkles,
  Square,
  Upload,
  UserCheck,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { SavedProject, VoiceGender, WatermarkSettings } from '../types';
import { bakeWatermarkOnCanvas, bakeWatermarkOnImageDataUrl } from '../lib/watermark';
import { ImageGenShimmerGrid } from './ImageGenShimmerGrid';

interface MediaStudioViewProps {
  isAdmin?: boolean;
  adminEmail?: string;
  adminUid?: string;
  userUid?: string;
  githubRepo: string;
  watermark: WatermarkSettings;
  canPhoto?: boolean;
  canVideo?: boolean;
  filterEnabled?: boolean;
  voiceGender?: VoiceGender;
  imageModel?: string;
  ttsModel?: string;
  onSaveMediaProject?: (proj: SavedProject) => void;
  onToast: (msg: string) => void;
}

type MediaTab = 'photo' | 'video' | 'character' | 'audio';
type CropPreset = 'original' | '1:1' | '16:9' | '9:16';

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const dataSize = length * numChannels * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export const MediaStudioView: React.FC<MediaStudioViewProps> = ({
  isAdmin = false,
  adminEmail,
  adminUid,
  userUid,
  githubRepo,
  watermark,
  canPhoto = true,
  canVideo = true,
  filterEnabled = true,
  voiceGender = 'female',
  imageModel = 'gemini-3.1-flash-lite-image',
  ttsModel = 'gemini-3.8-flash-lite-tts',
  onSaveMediaProject,
  onToast,
}) => {
  const [tab, setTab] = useState<MediaTab>('photo');

  // Photo & AI Image Generator
  const [aiImagePrompt, setAiImagePrompt] = useState('');
  const [aiAspectRatio, setAiAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [generatingImg, setGeneratingImg] = useState(false);
  const [generatedGallery, setGeneratedGallery] = useState<
    Array<{ id: string; url: string; prompt: string; model: string; createdAt: string; saved?: boolean; vanishing?: boolean }>
  >([]);
  const [mediaConfirmModal, setMediaConfirmModal] = useState<{
    kind: 'photo' | 'video' | 'audio';
    label: string;
    previousUrl?: string;
    onProceed: () => void;
    onDiscardPrevious: () => void;
  } | null>(null);

  const [photoSrc, setPhotoSrc] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [cropPreset, setCropPreset] = useState<CropPreset>('original');
  const [resizeMaxWidth, setResizeMaxWidth] = useState(1080);
  const [removeBgTolerance, setRemoveBgTolerance] = useState(0);
  const [posterTitle, setPosterTitle] = useState('');

  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  // Video & Screen Studio
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFileInfo, setVideoFileInfo] = useState<{
    name: string;
    sizeMb: number;
    durationSec: number;
  } | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [videoSpeed, setVideoSpeed] = useState(1);
  const [videoFilter, setVideoFilter] = useState<'none' | 'vivid' | 'warm' | 'noir'>('none');
  const [exportingVideo, setExportingVideo] = useState(false);
  const [exportedVideoUrl, setExportedVideoUrl] = useState('');
  const [screenRecording, setScreenRecording] = useState(false);
  const [screenBlobUrl, setScreenBlobUrl] = useState('');
  const [ffmpegYaml, setFfmpegYaml] = useState('');
  const [ffmpegWorkflowNote, setFfmpegWorkflowNote] = useState('');
  const [aiVideoPrompt, setAiVideoPrompt] = useState('');
  const [aiVideoBusy, setAiVideoBusy] = useState(false);
  const [aiVideoResultUrl, setAiVideoResultUrl] = useState('');
  const [aiVideoPlanText, setAiVideoPlanText] = useState('');

  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const screenRecorderRef = useRef<MediaRecorder | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  // Character Replace (Video + Reference Character Photo + Composite WebM)
  const [charVideoUrl, setCharVideoUrl] = useState('');
  const [charRefPhotoUrl, setCharRefPhotoUrl] = useState('');
  const [charRefScale, setCharRefScale] = useState(0.28);
  const [targetPoint, setTargetPoint] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [charPrompt, setCharPrompt] = useState(
    'Replace marked gameplay character with the uploaded reference character, preserving lighting and action pose'
  );
  const [charConsent, setCharConsent] = useState(false);
  const [charMotionMode, setCharMotionMode] = useState<'viggle_pose' | 'sam2_overlay'>('viggle_pose');
  const [charLoading, setCharLoading] = useState(false);
  const [charCompositeUrl, setCharCompositeUrl] = useState('');
  const [charRenderingClip, setCharRenderingClip] = useState(false);
  const [charResult, setCharResult] = useState<{
    message: string;
    script: string;
    apiPayloadConfig?: Record<string, unknown>;
  } | null>(null);
  const charCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const charRefImageObj = useRef<HTMLImageElement | null>(null);

  // Audio Studio + Gemini TTS
  const [audioFileName, setAudioFileName] = useState('');
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioStart, setAudioStart] = useState(0);
  const [audioEnd, setAudioEnd] = useState(10);
  const [normalizeAudio, setNormalizeAudio] = useState(true);
  const [noiseFilter, setNoiseFilter] = useState(true);
  const [mixGain, setMixGain] = useState(0.5);
  const [processedAudioUrl, setProcessedAudioUrl] = useState('');
  const [audioBusy, setAudioBusy] = useState(false);
  const [ttsPrompt, setTtsPrompt] = useState('');
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsAudioUrl, setTtsAudioUrl] = useState('');

  const primaryAudioBufferRef = useRef<AudioBuffer | null>(null);
  const mixAudioBufferRef = useRef<AudioBuffer | null>(null);

  const stopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!photoSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImageRef.current = img;
      renderPhotoCanvas(img);
    };
    img.src = photoSrc;
  }, [photoSrc, brightness, contrast, saturation, grayscale, cropPreset, resizeMaxWidth, removeBgTolerance, posterTitle, watermark]);

  const renderPhotoCanvas = (img: HTMLImageElement) => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (cropPreset !== 'original') {
      const targetRatio = cropPreset === '1:1' ? 1 : cropPreset === '16:9' ? 16 / 9 : 9 / 16;
      const srcRatio = img.width / img.height;
      if (srcRatio > targetRatio) {
        sw = Math.round(img.height * targetRatio);
        sx = Math.round((img.width - sw) / 2);
      } else {
        sh = Math.round(img.width / targetRatio);
        sy = Math.round((img.height - sh) / 2);
      }
    }

    const scale = Math.min(1, resizeMaxWidth / Math.max(1, sw));
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) grayscale(${grayscale}%)`;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.filter = 'none';

    if (removeBgTolerance > 0) {
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = frame.data;
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];
      const thresh = removeBgTolerance * 2.4;
      for (let i = 0; i < data.length; i += 4) {
        const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
        if (dist < thresh) data[i + 3] = 0;
      }
      ctx.putImageData(frame, 0, 0);
    }

    if (posterTitle.trim()) {
      const pad = Math.max(18, Math.round(canvas.height * 0.04));
      ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
      ctx.fillRect(0, canvas.height - pad * 2.6, canvas.width, pad * 2.6);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${Math.max(18, Math.round(canvas.width * 0.048))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(posterTitle.trim(), canvas.width / 2, canvas.height - pad * 1.3, canvas.width - 32);
    }

    bakeWatermarkOnCanvas(ctx, canvas.width, canvas.height, watermark, userUid);
  };

  const runGenerateAiPhotoCore = async () => {
    const clean = aiImagePrompt.trim();
    if (!clean || generatingImg) return;
    setGeneratingImg(true);
    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          aspectRatio: aiAspectRatio,
          model: imageModel,
          filterEnabled,
          referenceImageBase64: photoSrc.startsWith('data:image/') ? photoSrc : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) throw new Error(data.error || `HTTP ${res.status}`);
      const stampedUrl = await bakeWatermarkOnImageDataUrl(data.imageUrl, watermark, userUid);
      setPhotoSrc(stampedUrl);
      setGeneratedGallery((prev) => [
        {
          id: `gal_${Date.now()}`,
          url: stampedUrl,
          prompt: clean,
          model: data.model || imageModel,
          createdAt: new Date().toLocaleTimeString(),
          saved: false,
        },
        ...prev,
      ].slice(0, 16));
      onToast(
        data.fallbackUsed
          ? `ওয়াটারমার্কসহ ফ্লোব্যাক ইমেজ প্রস্তুত (${data.model || 'studio'})`
          : `ওয়াটারমার্কসহ ইমেজ তৈরি হয়েছে (${data.model})`
      );
    } catch {
      onToast('ইমেজ রেন্ডার করতে সাময়িক সমস্যা হয়েছে — আবার চেষ্টা করুন।');
    } finally {
      setGeneratingImg(false);
    }
  };

  const handleGenerateAiPhoto = async () => {
    if (!canPhoto && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের ফটো জেনারেশন বন্ধ রেখেছেন।');
      return;
    }
    const clean = aiImagePrompt.trim();
    if (!clean || generatingImg) return;
    const latestUnsaved = generatedGallery.find((g) => !g.saved && !g.vanishing);
    if (latestUnsaved) {
      setMediaConfirmModal({
        kind: 'photo',
        label: latestUnsaved.prompt || 'Previous AI Photo',
        previousUrl: latestUnsaved.url,
        onDiscardPrevious: () => {
          setGeneratedGallery((prev) =>
            prev.map((g) => (g.id === latestUnsaved.id ? { ...g, vanishing: true } : g))
          );
          window.setTimeout(() => {
            setGeneratedGallery((prev) => prev.filter((g) => g.id !== latestUnsaved.id));
          }, 520);
        },
        onProceed: () => {
          void runGenerateAiPhotoCore();
        },
      });
      return;
    }
    await runGenerateAiPhotoCore();
  };

  const runGenerateAiVideoCore = async () => {
    const clean = aiVideoPrompt.trim();
    if (!clean || aiVideoBusy) return;
    setAiVideoBusy(true);
    setAiVideoResultUrl('');
    setAiVideoPlanText('');
    try {
      const res = await fetch('/api/ai/video-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean, filterEnabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.videoDataUrl) {
        setAiVideoResultUrl(data.videoDataUrl);
        setVideoUrl(data.videoDataUrl);
        onToast(`AI ভিডিও তৈরি হয়েছে (${data.model})`);
      } else {
        setAiVideoPlanText(data.plan || 'স্টোরিবোর্ড ও FFmpeg রেন্ডার প্ল্যান তৈরি হয়েছে।');
        if (data.ffmpegYaml) setFfmpegYaml(data.ffmpegYaml);
        onToast('ভিডিও স্টোরিবোর্ড ও FFmpeg রেন্ডার স্ক্রিপ্ট প্রস্তুত');
      }
    } catch {
      onToast('ভিডিও স্টোরিবোর্ড তৈরিতে সাময়িক সমস্যা হয়েছে — আবার চেষ্টা করুন।');
    } finally {
      setAiVideoBusy(false);
    }
  };

  const handleGenerateAiVideo = async () => {
    if (!canVideo && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের ভিডিও সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    const clean = aiVideoPrompt.trim();
    if (!clean || aiVideoBusy) return;
    if (aiVideoResultUrl) {
      setMediaConfirmModal({
        kind: 'video',
        label: 'Previous AI Video',
        previousUrl: aiVideoResultUrl,
        onDiscardPrevious: () => {
          setAiVideoResultUrl('');
          setAiVideoPlanText('');
        },
        onProceed: () => {
          void runGenerateAiVideoCore();
        },
      });
      return;
    }
    await runGenerateAiVideoCore();
  };

  const handleSharePhotoDataUrl = async (dataUrl: string, title: string) => {
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      const file = new File([blob], 'bnx_studio_photo.png', { type: blob.type || 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({ title, text: 'Created with BNX AI STUDIO', files: [file] });
        onToast('ছবি শেয়ার করা হয়েছে');
        return;
      }
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
        onToast('ছবি ক্লিপবোর্ডে কপি হয়েছে');
        return;
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'bnx_studio_photo.png';
    a.click();
    onToast('ডাউনলোড করা হয়েছে — এখন যেকোনো অ্যাপে শেয়ার করুন');
  };

  const handleSavePhotoToProjects = () => {
    const canvas = photoCanvasRef.current;
    if (!canvas || !onSaveMediaProject) return;
    const dataUrl = canvas.toDataURL('image/webp', 0.86);
    onSaveMediaProject({
      id: `photo_${Date.now()}`,
      title: posterTitle.trim() || aiImagePrompt.trim().slice(0, 48) || 'BNX Studio Photo',
      category: 'photo',
      prompt: aiImagePrompt.trim() || 'Edited Studio Photo',
      res: `Watermarked photo (${canvas.width}x${canvas.height})`,
      model: imageModel,
      profile: 'Photo Studio',
      ms: 0,
      at: new Date().toLocaleString(),
      imageUrl: dataUrl,
    });
  };

  const handleStartCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onToast('এই ব্রাউজারে ক্যামেরা API সাপোর্ট নেই।');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      cameraStreamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      onToast('ক্যামেরা পারমিশন দেওয়া হয়নি — ফাইল থেকে ফটো বাছাই করতে পারেন।');
    }
  };

  const handleCapturePhoto = () => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    const temp = document.createElement('canvas');
    temp.width = vid.videoWidth || 1280;
    temp.height = vid.videoHeight || 720;
    const ctx = temp.getContext('2d');
    if (ctx) {
      ctx.drawImage(vid, 0, 0, temp.width, temp.height);
      setPhotoSrc(temp.toDataURL('image/png'));
      stopCamera();
      onToast('ছবি তোলা হয়েছে');
    }
  };

  const handleExportPhoto = (format: 'image/png' | 'image/jpeg' | 'image/webp') => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    const url = canvas.toDataURL(format, 0.92);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bnx_studio_photo.${ext}`;
    a.click();
    onToast(`ফটো এক্সপোর্ট সম্পন্ন (${ext.toUpperCase()})`);
  };

  const handleStartScreenRecording = async () => {
    if (!canVideo && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের ভিডিও সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      onToast('এই ব্রাউজারে স্ক্রিন রেকর্ড সাপোর্ট নেই (নতুন ডেস্কটপ ব্রাউজার বা APK প্রয়োজন)।');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      screenStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        setScreenBlobUrl(URL.createObjectURL(blob));
        setScreenRecording(false);
        stream.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        screenStreamRef.current = null;
        onToast('স্ক্রিন রেকর্ডিং প্রস্তুত হয়েছে');
      };
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          if (rec.state !== 'inactive') {
            try {
              rec.stop();
            } catch {
              setScreenRecording(false);
            }
          }
        };
      }
      screenRecorderRef.current = rec;
      rec.start();
      setScreenRecording(true);
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errName === 'SecurityError' || /sandbox|display-capture|permission/i.test(errMsg)) {
        onToast('প্রিভিউ iframe স্যান্ডবক্সে স্ক্রিন শেয়ার সীমাবদ্ধ — নতুন ট্যাবে খুলে চেষ্টা করুন।');
      } else if (errName === 'NotAllowedError') {
        onToast('স্ক্রিন শেয়ার পারমিশন বাতিল হয়েছে।');
      } else {
        onToast('স্ক্রিন শেয়ার/রেকর্ডিং শুরু করা যায়নি।');
      }
    }
  };

  const handleExportTrimmedVideo = async () => {
    if (!canVideo && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের ভিডিও সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    const vid = videoPlayerRef.current;
    if (!vid || !videoUrl || exportingVideo) return;
    setExportingVideo(true);
    setExportedVideoUrl('');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1280, vid.videoWidth || 720);
      canvas.height = Math.round(
        canvas.width * ((vid.videoHeight || 720) / Math.max(1, vid.videoWidth || 1280))
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const startSec = Math.max(0, trimStart);
      const endSec = Math.max(startSec + 0.5, Math.min(videoFileInfo?.durationSec || 10, trimEnd));

      vid.currentTime = startSec;
      vid.playbackRate = videoSpeed;

      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          vid.removeEventListener('seeked', onSeeked);
          resolve();
        };
        vid.addEventListener('seeked', onSeeked);
      });

      rec.start();
      await vid.play();

      const filterCss =
        videoFilter === 'vivid'
          ? 'contrast(118%) saturate(135%)'
          : videoFilter === 'warm'
          ? 'sepia(25%) saturate(120%)'
          : videoFilter === 'noir'
          ? 'grayscale(100%) contrast(120%)'
          : 'none';

      await new Promise<void>((resolve) => {
        const tick = () => {
          ctx.filter = filterCss;
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          ctx.filter = 'none';
          bakeWatermarkOnCanvas(ctx, canvas.width, canvas.height, watermark, userUid);
          if (vid.currentTime >= endSec || vid.ended || vid.paused) {
            vid.pause();
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      await new Promise<void>((resolve) => {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          setExportedVideoUrl(URL.createObjectURL(blob));
          resolve();
        };
        rec.stop();
      });

      onToast('ওয়াটারমার্কসহ ভিডিও রেন্ডার সম্পন্ন হয়েছে');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'ভিডিও এক্সপোর্ট ব্যর্থ হয়েছে');
    } finally {
      setExportingVideo(false);
    }
  };

  const handleGenerateFfmpegWorkflow = async () => {
    try {
      const res = await fetch('/api/github/ffmpeg-workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isAdmin ? { repo: githubRepo, adminEmail, adminUid } : {}),
      });
      const data = await res.json();
      setFfmpegYaml(data.workflowYaml || '');
      if (data.committed) {
        setFfmpegWorkflowNote(`GitHub Actions-এ পুশ হয়েছে: ${data.workflowUrl}`);
        onToast('FFmpeg workflow GitHub-এ পুশ হয়েছে');
      } else {
        setFfmpegWorkflowNote(data.reason || 'FFmpeg workflow YAML তৈরি হয়েছে');
      }
    } catch {
      onToast('FFmpeg workflow তৈরি করতে সমস্যা হয়েছে');
    }
  };

  const drawCharPreviewFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    nx: number,
    ny: number
  ) => {
    const cx = nx * w;
    const cy = ny * h;
    if (charRefImageObj.current) {
      const charImg = charRefImageObj.current;
      const drawH = Math.max(48, Math.round(h * charRefScale));
      const drawW = Math.round(drawH * (charImg.width / Math.max(1, charImg.height)));
      ctx.save();
      ctx.shadowColor = 'rgba(34,211,238,0.65)';
      ctx.shadowBlur = 12;
      ctx.drawImage(charImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const refreshCharCanvas = (nx = targetPoint.x, ny = targetPoint.y) => {
    const canvas = charCanvasRef.current;
    if (!canvas || !charVideoUrl) return;
    const v = document.createElement('video');
    v.src = charVideoUrl;
    v.muted = true;
    v.onloadeddata = () => {
      v.currentTime = 0.1;
    };
    v.onseeked = () => {
      canvas.width = Math.min(720, v.videoWidth || 640);
      canvas.height = Math.round(
        canvas.width * ((v.videoHeight || 360) / Math.max(1, v.videoWidth || 640))
      );
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        drawCharPreviewFrame(ctx, canvas.width, canvas.height, nx, ny);
      }
    };
  };

  const handleLoadCharacterVideo = (file: File) => {
    const url = URL.createObjectURL(file);
    setCharVideoUrl(url);
    setCharCompositeUrl('');
    window.setTimeout(() => refreshCharCanvas(targetPoint.x, targetPoint.y), 80);
  };

  const handleLoadCharRefPhoto = (file: File) => {
    const url = URL.createObjectURL(file);
    setCharRefPhotoUrl(url);
    const img = new Image();
    img.onload = () => {
      charRefImageObj.current = img;
      refreshCharCanvas(targetPoint.x, targetPoint.y);
      onToast('রেফারেন্স ক্যারেক্টার ফটো যুক্ত হয়েছে');
    };
    img.src = url;
  };

  const handleCharacterCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = charCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTargetPoint({ x: nx, y: ny });
    refreshCharCanvas(nx, ny);
  };

  const handleRenderCharCompositeClip = async () => {
    if (!charVideoUrl || !charRefImageObj.current || charRenderingClip) return;
    setCharRenderingClip(true);
    setCharCompositeUrl('');
    try {
      const vid = document.createElement('video');
      vid.src = charVideoUrl;
      vid.muted = true;
      await new Promise<void>((resolve) => {
        vid.onloadedmetadata = () => resolve();
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(720, vid.videoWidth || 640);
      canvas.height = Math.round(
        canvas.width * ((vid.videoHeight || 360) / Math.max(1, vid.videoWidth || 640))
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const stream = canvas.captureStream(25);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const endSec = Math.min(5, vid.duration || 5);
      vid.currentTime = 0;
      rec.start();
      await vid.play();

      await new Promise<void>((resolve) => {
        const tick = () => {
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          drawCharPreviewFrame(ctx, canvas.width, canvas.height, targetPoint.x, targetPoint.y);
          bakeWatermarkOnCanvas(ctx, canvas.width, canvas.height, watermark, userUid);
          if (vid.currentTime >= endSec || vid.ended || vid.paused) {
            vid.pause();
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      await new Promise<void>((resolve) => {
        rec.onstop = () => {
          setCharCompositeUrl(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })));
          resolve();
        };
        rec.stop();
      });
      onToast('৫ সেকেন্ডের ক্যারেক্টার প্রিভিউ ক্লিপ তৈরি হয়েছে');
    } catch {
      onToast('কম্পোজিট প্রিভিউ তৈরি ব্যর্থ হয়েছে');
    } finally {
      setCharRenderingClip(false);
    }
  };

  const handleRunCharacterReplace = async () => {
    if (!canVideo && !isAdmin) {
      onToast('অ্যাডমিন আপনার অ্যাকাউন্টের ভিডিও সুবিধা বন্ধ রেখেছেন।');
      return;
    }
    setCharLoading(true);
    try {
      const res = await fetch('/api/ai/character-replace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'gameplay',
          prompt: charPrompt,
          characterDescription: charPrompt,
          hasCharacterPhoto: Boolean(charRefPhotoUrl),
          aspectRatio: aiAspectRatio,
          resolution: '720p',
          targetPoint,
          durationSec: 5,
          motionMode: charMotionMode,
          consentConfirmed: charConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setCharResult({
        message: data.message,
        script: data.script,
        apiPayloadConfig: data.apiPayloadConfig,
      });
      if (charVideoUrl && charRefImageObj.current) {
        void handleRenderCharCompositeClip();
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Character replace ব্যর্থ হয়েছে');
    } finally {
      setCharLoading(false);
    }
  };

  const handleGenerateGeminiTts = async () => {
    const clean = ttsPrompt.trim();
    if (!clean || ttsBusy) return;
    setTtsBusy(true);
    setTtsAudioUrl('');
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          voiceGender: voiceGender === 'male' ? 'male' : 'female',
          model: ttsModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setTtsAudioUrl(data.audioDataUrl);
      onToast(`Gemini TTS ভয়েস প্রস্তুত (${data.voiceName})`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'TTS ভয়েস তৈরি ব্যর্থ হয়েছে');
    } finally {
      setTtsBusy(false);
    }
  };

  const handleLoadPrimaryAudio = async (file: File) => {
    setAudioBusy(true);
    setProcessedAudioUrl('');
    try {
      const buf = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(buf);
      primaryAudioBufferRef.current = decoded;
      setAudioFileName(file.name);
      setAudioDuration(Number(decoded.duration.toFixed(1)));
      setAudioStart(0);
      setAudioEnd(Number(Math.min(30, decoded.duration).toFixed(1)));
      await ctx.close();
      onToast(`অডিও লোড হয়েছে (${decoded.duration.toFixed(1)}s)`);
    } catch {
      onToast('এই ফাইল থেকে অডিও ডিকোড করা যায়নি।');
    } finally {
      setAudioBusy(false);
    }
  };

  const handleLoadMixTrack = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      mixAudioBufferRef.current = await ctx.decodeAudioData(buf);
      await ctx.close();
      onToast(`মিক্স ট্র্যাক লোড হয়েছে: ${file.name}`);
    } catch {
      onToast('মিক্স ট্র্যাক ডিকোড করা যায়নি');
    }
  };

  const handleRenderAudioWav = async () => {
    const src = primaryAudioBufferRef.current;
    if (!src) return;
    setAudioBusy(true);
    try {
      const startSec = Math.max(0, audioStart);
      const endSec = Math.max(startSec + 0.5, Math.min(src.duration, audioEnd));
      const clipLen = Math.max(1, Math.floor((endSec - startSec) * src.sampleRate));

      const offline = new OfflineAudioContext(
        Math.min(2, src.numberOfChannels),
        clipLen,
        src.sampleRate
      );

      const primaryNode = offline.createBufferSource();
      primaryNode.buffer = src;

      let lastNode: AudioNode = primaryNode;
      if (noiseFilter) {
        const hp = offline.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 110;
        const lp = offline.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 7800;
        lastNode.connect(hp);
        hp.connect(lp);
        lastNode = lp;
      }

      lastNode.connect(offline.destination);
      primaryNode.start(0, startSec, endSec - startSec);

      if (mixAudioBufferRef.current) {
        const mixNode = offline.createBufferSource();
        mixNode.buffer = mixAudioBufferRef.current;
        const g = offline.createGain();
        g.gain.value = mixGain;
        mixNode.connect(g);
        g.connect(offline.destination);
        mixNode.start(0, 0, endSec - startSec);
      }

      const rendered = await offline.startRendering();

      if (normalizeAudio) {
        let peak = 0;
        for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
          const data = rendered.getChannelData(ch);
          for (let i = 0; i < data.length; i++) {
            const abs = Math.abs(data[i]);
            if (abs > peak) peak = abs;
          }
        }
        if (peak > 0.01) {
          const factor = 0.92 / peak;
          for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
            const data = rendered.getChannelData(ch);
            for (let i = 0; i < data.length; i++) {
              data[i] *= factor;
            }
          }
        }
      }

      const wavBlob = encodeWavFromAudioBuffer(rendered);
      setProcessedAudioUrl(URL.createObjectURL(wavBlob));
      onToast('WAV অডিও তৈরি সম্পন্ন');
    } catch {
      onToast('অডিও প্রসেস ব্যর্থ হয়েছে');
    } finally {
      setAudioBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      {/* Studio Header & Mode Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              BNX Media, Photo &amp; Character Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AI ফটো জেনারেশন ও এডিটর, ক্যামেরা, ভিডিও ট্রিম, ক্যারেক্টার রিপ্লেস এবং AI TTS ভয়েস স্টুডিও।
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:flex">
            {[
              { id: 'photo' as const, label: 'Photo & AI', icon: <ImageIcon className="h-3.5 w-3.5" /> },
              { id: 'video' as const, label: 'Video & Screen', icon: <Film className="h-3.5 w-3.5" /> },
              { id: 'character' as const, label: 'Char Replace', icon: <Wand2 className="h-3.5 w-3.5" /> },
              { id: 'audio' as const, label: 'Audio & TTS', icon: <Music2 className="h-3.5 w-3.5" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                  tab === item.id
                    ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* PHOTO, AI GENERATOR & CAMERA STUDIO */}
      {tab === 'photo' && (
        <div className="space-y-4">
          {/* AI Photo Generation Bar */}
          <div
            className={`rounded-2xl border border-cyan-500/30 bg-white/90 p-4 dark:bg-slate-900/85 ${
              generatingImg ? 'bnx-scan-overlay' : ''
            }`}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Sparkles className="h-4 w-4 text-cyan-500" />
                <span>AI Image Generator &amp; Identity Editor ({imageModel})</span>
                <span className="bnx-next-level-badge inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2 py-0.5 font-mono text-[9px] font-extrabold text-white">
                  Next Level
                </span>
              </div>
              <div className="flex gap-1">
                {(['1:1', '16:9', '9:16'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAiAspectRatio(ar)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      aiAspectRatio === ar
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={aiImagePrompt}
                onChange={(e) => setAiImagePrompt(e.target.value)}
                placeholder="যেকোনো ফটো বা পোস্টার বর্ণনা লিখুন (অথবা নিচে ফটো আপলোড করে এডিট প্রম্পট দিন)…"
                className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={generatingImg || !aiImagePrompt.trim() || (!canPhoto && !isAdmin)}
                onClick={handleGenerateAiPhoto}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {generatingImg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {generatingImg ? 'Generating…' : 'Generate Photo'}
              </button>
            </div>
            {generatingImg && (
              <div className="mt-3 flex justify-center border-t border-slate-200 pt-3 dark:border-slate-800">
                <ImageGenShimmerGrid
                  aspectRatio={aiAspectRatio}
                  label={`Rendering ${aiAspectRatio} photo with BNX Studio…`}
                />
              </div>
            )}
            {generatedGallery.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Generated Media Gallery ({generatedGallery.length})</span>
                  <button
                    type="button"
                    onClick={() => setGeneratedGallery([])}
                    className="text-[10px] font-semibold text-rose-500 hover:underline"
                  >
                    Clear Strip
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {generatedGallery.map((item) => (
                    <div
                      key={item.id}
                      className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1.5 transition-all dark:border-slate-800 dark:bg-slate-950/70 ${
                        item.vanishing ? 'bnx-vanishing' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPhotoSrc(item.url)}
                        title="এডিটরে লোড করুন"
                        className="block w-full overflow-hidden rounded-lg"
                      >
                        <img
                          src={item.url}
                          alt={item.prompt}
                          className="h-24 w-full object-cover transition hover:scale-105"
                        />
                      </button>
                      <div className="mt-1 line-clamp-1 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                        {item.prompt}
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        <a
                          href={item.url}
                          download={`bnx_${item.id}.png`}
                          onClick={() =>
                            setGeneratedGallery((prev) =>
                              prev.map((g) => (g.id === item.id ? { ...g, saved: true } : g))
                            )
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-cyan-600 py-1 text-[10px] font-bold text-white"
                        >
                          <Download className="h-3 w-3" />
                          Save
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setGeneratedGallery((prev) =>
                              prev.map((g) => (g.id === item.id ? { ...g, vanishing: true } : g))
                            );
                            window.setTimeout(() => {
                              setGeneratedGallery((prev) => prev.filter((g) => g.id !== item.id));
                            }, 520);
                          }}
                          title="Discard (Invisible Vanish)"
                          className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 px-2 py-1 text-[10px] font-bold text-rose-500 hover:bg-rose-500/15"
                        >
                          ×
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSharePhotoDataUrl(item.url, item.prompt)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Share2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div
              onPaste={(e) => {
                const items = Array.from(e.clipboardData?.items || []);
                const imgItem = items.find((it) => it.type.startsWith('image/'));
                const f = imgItem?.getAsFile();
                if (f) {
                  e.preventDefault();
                  setPhotoSrc(URL.createObjectURL(f));
                  onToast('ক্লিপবোর্ড থেকে ছবি লোড হয়েছে');
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = Array.from(e.dataTransfer?.files || []).find((file) =>
                  file.type.startsWith('image/')
                );
                if (f) {
                  setPhotoSrc(URL.createObjectURL(f));
                  onToast(`ছবি লোড হয়েছে: ${f.name}`);
                }
              }}
              className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-7"
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white hover:bg-cyan-500">
                  <Upload className="h-3.5 w-3.5" />
                  Pick Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setPhotoSrc(URL.createObjectURL(f));
                      e.target.value = '';
                    }}
                  />
                </label>
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Camera
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Capture
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-bold text-rose-500"
                    >
                      Close
                    </button>
                  </>
                )}
              </div>

              {cameraActive && (
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="mb-3 w-full rounded-2xl border border-cyan-500/40 bg-black"
                />
              )}

              <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-slate-100/80 p-2 dark:border-slate-700 dark:bg-slate-950/70">
                {photoSrc ? (
                  <canvas ref={photoCanvasRef} className="max-h-[400px] max-w-full rounded-xl" />
                ) : (
                  <div className="px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    উপর থেকে AI দিয়ে ছবি তৈরি করুন, অথবা ছবি পেস্ট (Ctrl+V) / ড্র্যাগ-অ্যান্ড-ড্রপ / ক্যামেরা থেকে বাছাই করুন।
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sliders className="h-4 w-4 text-cyan-500" />
                Adjustments, Watermark &amp; Export
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(['original', '1:1', '16:9', '9:16'] as CropPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCropPreset(p)}
                    className={`min-h-[32px] rounded-xl text-xs font-bold ${
                      cropPreset === p
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    {p === 'original' ? 'Full' : p}
                  </button>
                ))}
              </div>

              {[
                { label: 'Brightness', val: brightness, min: 40, max: 180, set: setBrightness },
                { label: 'Contrast', val: contrast, min: 40, max: 180, set: setContrast },
                { label: 'Saturation', val: saturation, min: 0, max: 200, set: setSaturation },
                { label: 'B&W Grayscale', val: grayscale, min: 0, max: 100, set: setGrayscale },
              ].map((s) => (
                <div key={s.label}>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>{s.label}</span>
                    <span className="font-mono tabular-nums">{s.val}%</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.val}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                </div>
              ))}

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <Eraser className="h-3 w-3 text-pink-500" />
                    Background Matte Removal
                  </span>
                  <span className="font-mono tabular-nums">{removeBgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={removeBgTolerance}
                  onChange={(e) => setRemoveBgTolerance(Number(e.target.value))}
                  className="w-full accent-pink-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">Max Width</label>
                  <input
                    type="number"
                    min={200}
                    max={2400}
                    value={resizeMaxWidth}
                    onChange={(e) => setResizeMaxWidth(Number(e.target.value) || 1080)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">Poster Headline</label>
                  <input
                    value={posterTitle}
                    onChange={(e) => setPosterTitle(e.target.value)}
                    placeholder="Optional text overlay"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={!photoSrc}
                  onClick={() => handleExportPhoto('image/png')}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-2.5 text-xs font-bold text-white disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  disabled={!photoSrc}
                  onClick={() => handleExportPhoto('image/jpeg')}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2.5 text-xs font-bold disabled:opacity-45 dark:border-slate-700"
                >
                  JPG
                </button>
                <button
                  type="button"
                  disabled={!photoSrc}
                  onClick={() => handleExportPhoto('image/webp')}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2.5 text-xs font-bold disabled:opacity-45 dark:border-slate-700"
                >
                  WebP
                </button>
                {onSaveMediaProject && (
                  <button
                    type="button"
                    disabled={!photoSrc}
                    onClick={handleSavePhotoToProjects}
                    className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 disabled:opacity-45 dark:text-emerald-300"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  disabled={!photoSrc}
                  onClick={() => {
                    const canvas = photoCanvasRef.current;
                    if (canvas) {
                      void handleSharePhotoDataUrl(
                        canvas.toDataURL('image/png'),
                        posterTitle.trim() || aiImagePrompt.trim() || 'BNX Studio Photo'
                      );
                    }
                  }}
                  className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 text-xs font-bold text-indigo-700 disabled:opacity-45 dark:text-indigo-300"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIDEO & SCREEN CAPTURE STUDIO */}
      {tab === 'video' && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border border-cyan-500/30 bg-white/90 p-4 dark:bg-slate-900/85 ${
              aiVideoBusy ? 'bnx-scan-overlay' : ''
            }`}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Sparkles className="h-4 w-4 text-cyan-500" />
                <span>AI Video Generator (gemini-omni-1.2-flash)</span>
                <span className="bnx-next-level-badge inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2 py-0.5 font-mono text-[9px] font-extrabold text-white">
                  Next Level
                </span>
              </div>
              <span className="font-mono text-[10px] text-cyan-500">[NEW PUBLISHED]</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={aiVideoPrompt}
                onChange={(e) => setAiVideoPrompt(e.target.value)}
                placeholder="যেকোনো ভিডিওর দৃশ্য বা শর্ট ক্লিপ প্রম্পট লিখুন…"
                className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={aiVideoBusy || !aiVideoPrompt.trim() || (!canVideo && !isAdmin)}
                onClick={handleGenerateAiVideo}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {aiVideoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                {aiVideoBusy ? 'Generating Video…' : 'Generate AI Video'}
              </button>
            </div>
            {aiVideoResultUrl && (
              <div className="mt-3 space-y-2">
                <video src={aiVideoResultUrl} controls playsInline className="max-h-[280px] w-full rounded-xl bg-black" />
                <a
                  href={aiVideoResultUrl}
                  download="bnx_ai_video.mp4"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download AI Video
                </a>
              </div>
            )}
            {aiVideoPlanText && !aiVideoResultUrl && (
              <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-3 text-xs text-slate-200">
                {aiVideoPlanText}
              </pre>
            )}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = Array.from(e.dataTransfer?.files || []).find((file) =>
                file.type.startsWith('video/')
              );
              if (f) {
                setVideoUrl(URL.createObjectURL(f));
                setExportedVideoUrl('');
                setVideoFileInfo({
                  name: f.name,
                  sizeMb: Number((f.size / (1024 * 1024)).toFixed(2)),
                  durationSec: 15,
                });
                onToast(`ভিডিও লোড হয়েছে: ${f.name}`);
              }
            }}
            className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold">ভিডিও ট্রিম, ফিল্টার ও স্ক্রিন রেকর্ডার</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ওয়াটারমার্ক সুরক্ষাসহ ব্রাউজারে দ্রুত ট্রিম ও রেন্ডার করুন অথবা GitHub Actions FFmpeg চালান।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  Select Video
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = URL.createObjectURL(f);
                      setVideoUrl(url);
                      setExportedVideoUrl('');
                      setVideoFileInfo({
                        name: f.name,
                        sizeMb: Number((f.size / (1024 * 1024)).toFixed(2)),
                        durationSec: 15,
                      });
                      e.target.value = '';
                    }}
                  />
                </label>
                {!screenRecording ? (
                  <button
                    type="button"
                    onClick={handleStartScreenRecording}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Record Screen
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => screenRecorderRef.current?.stop()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop Rec
                  </button>
                )}
              </div>
            </div>

            {screenBlobUrl && (
              <div className="mt-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <span>Screen Recording Ready</span>
                  <a href={screenBlobUrl} download="bnx_screen_recording.webm" className="underline">
                    Download .webm
                  </a>
                </div>
                <video src={screenBlobUrl} controls className="max-h-[240px] w-full rounded-xl bg-black" />
              </div>
            )}

            {videoUrl && (
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <video
                    ref={videoPlayerRef}
                    src={videoUrl}
                    controls
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration || 10;
                      setVideoFileInfo((prev) =>
                        prev ? { ...prev, durationSec: Number(dur.toFixed(1)) } : null
                      );
                      setTrimEnd(Number(Math.min(15, dur).toFixed(1)));
                    }}
                    className="max-h-[320px] w-full rounded-2xl bg-black"
                  />
                  {videoFileInfo && (
                    <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                      ফাইল: <strong>{videoFileInfo.name}</strong> · সাইজ: <strong>{videoFileInfo.sizeMb} MB</strong> · দৈর্ঘ্য:{' '}
                      <strong>{videoFileInfo.durationSec}s</strong>
                    </div>
                  )}
                </div>

                <div className="space-y-3 lg:col-span-5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Start (sec)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={trimStart}
                        onChange={(e) => setTrimStart(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">End (sec)</label>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={trimEnd}
                        onChange={(e) => setTrimEnd(Number(e.target.value) || 5)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">Playback Speed ({videoSpeed}x)</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0.5, 1, 1.5, 2].map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setVideoSpeed(sp)}
                          className={`min-h-[34px] rounded-xl text-xs font-bold ${
                            videoSpeed === sp
                              ? 'bg-cyan-600 text-white'
                              : 'border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                        >
                          {sp}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">Color Preset</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['none', 'vivid', 'warm', 'noir'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setVideoFilter(f)}
                          className={`min-h-[34px] rounded-xl text-xs font-bold capitalize ${
                            videoFilter === f
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={exportingVideo}
                    onClick={handleExportTrimmedVideo}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Scissors className="h-4 w-4" />
                    {exportingVideo ? 'রেন্ডার হচ্ছে…' : 'Render Trimmed Clip (.webm)'}
                  </button>

                  {exportedVideoUrl && (
                    <a
                      href={exportedVideoUrl}
                      download="bnx_trimmed_video.webm"
                      className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                      Download Rendered Video
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-sm font-bold">Heavy GitHub Actions FFmpeg Pipeline</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  বড় MP4 ভিডিও প্রসেসিংয়ের জন্য সেন্ট্রাল GitHub Actions-এ FFmpeg ওয়ার্কফ্লো যুক্ত করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateFfmpegWorkflow}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-xs font-bold text-cyan-700 dark:text-cyan-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Setup FFmpeg Workflow
              </button>
            </div>
            {ffmpegWorkflowNote && (
              <p className="mt-2 text-xs text-cyan-600 dark:text-cyan-400">{ffmpegWorkflowNote}</p>
            )}
            {ffmpegYaml && (
              <pre className="mt-3 max-h-56 overflow-auto rounded-2xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                {ffmpegYaml}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* CHARACTER REPLACE STUDIO (VIDEO + CHARACTER PHOTO + LIVE PREVIEW) */}
      {tab === 'character' && (
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>সতর্কতা ও নীতিমালা:</strong> এই ফিচার শুধুমাত্র গেমপ্লে বা নিজের অনুমোদিত ভিডিওতে ক্যারেক্টার পরিবর্তনের জন্য। মূল ভিডিওর সাথে রেফারেন্স ক্যারেক্টার ফটো যুক্ত করে লাইভ প্রিভিউ ও SAM-2 + FFmpeg পাইপলাইন নিন।
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  1. Upload Video
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLoadCharacterVideo(f);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white">
                  <UserCheck className="h-3.5 w-3.5" />
                  2. Character Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLoadCharRefPhoto(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {charRefPhotoUrl && (
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-2">
                  <img
                    src={charRefPhotoUrl}
                    alt="Reference Character"
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                  <div className="flex-1 text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      Reference Character Attached
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-[11px] text-slate-500">Scale:</span>
                      <input
                        type="range"
                        min={0.12}
                        max={0.65}
                        step={0.02}
                        value={charRefScale}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCharRefScale(v);
                          refreshCharCanvas(targetPoint.x, targetPoint.y);
                        }}
                        className="w-32 accent-cyan-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/90 p-2 dark:border-slate-800">
                {charVideoUrl ? (
                  <canvas
                    ref={charCanvasRef}
                    onClick={handleCharacterCanvasClick}
                    className="max-w-full cursor-crosshair rounded-xl"
                  />
                ) : (
                  <p className="px-4 text-center text-xs text-slate-400">
                    ১. গেমপ্লে ভিডিও এবং ২. নতুন ক্যারেক্টারের ফটো আপলোড করে ফ্রেমে লক্ষ্য স্থানে ক্লিক করুন।
                  </p>
                )}
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                Target point: x={targetPoint.x.toFixed(2)}, y={targetPoint.y.toFixed(2)}
              </p>
            </div>

            <div className="space-y-3 lg:col-span-6">
              <div>
                <label className="mb-1 block text-xs font-semibold">Motion Extraction Pipeline</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCharMotionMode('viggle_pose')}
                    className={`min-h-[34px] rounded-xl px-2.5 text-xs font-bold transition ${
                      charMotionMode === 'viggle_pose'
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    Viggle Pose &amp; Skeleton
                  </button>
                  <button
                    type="button"
                    onClick={() => setCharMotionMode('sam2_overlay')}
                    className={`min-h-[34px] rounded-xl px-2.5 text-xs font-bold transition ${
                      charMotionMode === 'sam2_overlay'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    SAM-2 Mask &amp; Inpaint
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">নতুন ক্যারেক্টার নির্দেশনা ও মোশন</label>
                <textarea
                  rows={3}
                  value={charPrompt}
                  onChange={(e) => setCharPrompt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={charConsent}
                  onChange={(e) => setCharConsent(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span>
                  আমি নিশ্চিত করছি এটি আমার নিজের বা অনুমোদিত গেমপ্লে ক্লিপ এবং কোনো বাস্তব ব্যক্তির অনুমতিহীন ডিপফেক নয়।
                </span>
              </label>

              <button
                type="button"
                disabled={charLoading || charRenderingClip}
                onClick={handleRunCharacterReplace}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4" />
                {charLoading || charRenderingClip
                  ? 'রেন্ডার ও পাইপলাইন তৈরি হচ্ছে…'
                  : 'Render Composite Preview & Pipeline'}
              </button>

              {charCompositeUrl && (
                <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <span>Composite Video Ready (Watermarked)</span>
                    <a
                      href={charCompositeUrl}
                      download="bnx_character_replace_preview.webm"
                      className="underline"
                    >
                      Download .webm
                    </a>
                  </div>
                  <video src={charCompositeUrl} controls className="max-h-[200px] w-full rounded-xl bg-black" />
                </div>
              )}

              {charResult && (
                <div className="space-y-2.5 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-3">
                  <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
                    <span>{charResult.message}</span>
                  </div>
                  {charResult.apiPayloadConfig && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <span>Motion-Sync API Payload JSON</span>
                        <button
                          type="button"
                          onClick={() => {
                            const txt = JSON.stringify(charResult.apiPayloadConfig, null, 2);
                            navigator.clipboard?.writeText(txt).then(() => {
                              onToast('Motion-Sync JSON Payload কপি হয়েছে');
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-0.5 text-[10px] hover:border-cyan-500 dark:border-slate-700"
                        >
                          <Copy className="h-3 w-3" />
                          Copy JSON
                        </button>
                      </div>
                      <pre className="max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-cyan-200">
                        {JSON.stringify(charResult.apiPayloadConfig, null, 2)}
                      </pre>
                    </div>
                  )}
                  <pre className="max-h-44 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                    {charResult.script}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SOUND, GEMINI TTS & AUDIO STUDIO */}
      {tab === 'audio' && (
        <div className="space-y-4">
          {/* Gemini AI Voice Synthesizer */}
          <div
            className={`rounded-2xl border border-violet-500/30 bg-white/90 p-4 dark:bg-slate-900/85 ${
              ttsBusy ? 'bnx-scan-overlay' : ''
            }`}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                <Volume2 className="h-4 w-4 text-violet-500" />
                <span>Gemini AI Voice Generator ({voiceGender === 'male' ? 'Male · Charon' : 'Female · Kore'})</span>
                <span className="bnx-next-level-badge inline-flex items-center rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 px-2 py-0.5 font-mono text-[9px] font-extrabold text-white">
                  Next Level
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">{ttsModel}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={ttsPrompt}
                onChange={(e) => setTtsPrompt(e.target.value)}
                placeholder="বাংলা বা English টেক্সট লিখুন — সাথে সাথে অডিও ভয়েস তৈরি হবে…"
                className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={ttsBusy || !ttsPrompt.trim()}
                onClick={handleGenerateGeminiTts}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-bold text-white disabled:opacity-50"
              >
                {ttsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {ttsBusy ? 'Synthesizing…' : 'Generate Voice'}
              </button>
            </div>
            {ttsAudioUrl && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <audio src={ttsAudioUrl} controls className="flex-1" />
                <a
                  href={ttsAudioUrl}
                  download={`bnx_tts_${voiceGender}.wav`}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save Voice
                </a>
              </div>
            )}
          </div>

          {/* Local Audio Mixer & Extractor */}
          <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="font-display text-base font-bold">অডিও মিক্সার, ট্রিম ও নয়েজ ফিল্টার</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              অডিও বা ভিডিও ফাইল থেকে অডিও আলাদা করে নর্মালাইজ ও মিক্স করে WAV ডাউনলোড করুন।
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-pink-600 px-3.5 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                Load Audio / Video
                <input
                  type="file"
                  accept="audio/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLoadPrimaryAudio(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
                <Music2 className="h-3.5 w-3.5" />
                Optional Mix Track
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLoadMixTrack(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {audioFileName && (
              <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="text-xs font-semibold">
                  Loaded: <span className="text-pink-500">{audioFileName}</span> ({audioDuration}s)
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Start (sec)</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={audioStart}
                      onChange={(e) => setAudioStart(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">End (sec)</label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={audioEnd}
                      onChange={(e) => setAudioEnd(Number(e.target.value) || 10)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Mix Volume ({Math.round(mixGain * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={mixGain}
                      onChange={(e) => setMixGain(Number(e.target.value))}
                      className="w-full accent-pink-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={noiseFilter}
                      onChange={(e) => setNoiseFilter(e.target.checked)}
                    />
                    Background Noise Filter
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={normalizeAudio}
                      onChange={(e) => setNormalizeAudio(e.target.checked)}
                    />
                    Normalize Volume
                  </label>
                </div>

                <button
                  type="button"
                  disabled={audioBusy}
                  onClick={handleRenderAudioWav}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 px-4 text-xs font-bold text-white"
                >
                  <Play className="h-3.5 w-3.5" />
                  {audioBusy ? 'প্রসেস হচ্ছে…' : 'Process & Export WAV'}
                </button>

                {processedAudioUrl && (
                  <div className="space-y-2 pt-2">
                    <audio src={processedAudioUrl} controls className="w-full" />
                    <a
                      href={processedAudioUrl}
                      download="bnx_studio_audio.wav"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .WAV
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {mediaConfirmModal && (
        <div className="fixed inset-0 z-[99992] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-cyan-500/40 bg-[#070d1c] p-5 text-slate-100 shadow-2xl">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-wider text-cyan-400 uppercase">
                Smart Media Lifecycle · [NEW PUBLISHED]
              </div>
              <h3 className="font-display mt-1 text-base font-extrabold text-white">
                Keep/Download previous media or Discard?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                নতুন {mediaConfirmModal.kind} তৈরি করার আগে আগের অসংরক্ষিত মিডিয়াটি ({mediaConfirmModal.label}) রেখে দিতে চান নাকি মুছে (Invisible Vanish) ফেলতে চান?
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {mediaConfirmModal.previousUrl && (
                <a
                  href={mediaConfirmModal.previousUrl}
                  download={`bnx_saved_${mediaConfirmModal.kind}_${Date.now()}.${mediaConfirmModal.kind === 'video' ? 'mp4' : 'png'}`}
                  onClick={() => {
                    const proceed = mediaConfirmModal.onProceed;
                    setMediaConfirmModal(null);
                    proceed();
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Keep &amp; Generate
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  const discard = mediaConfirmModal.onDiscardPrevious;
                  const proceed = mediaConfirmModal.onProceed;
                  setMediaConfirmModal(null);
                  discard();
                  proceed();
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
              >
                Discard &amp; Vanish
              </button>
              <button
                type="button"
                onClick={() => setMediaConfirmModal(null)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
