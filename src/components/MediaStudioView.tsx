import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eraser,
  Film,
  Image as ImageIcon,
  Monitor,
  Music2,
  Play,
  Scissors,
  ShieldAlert,
  Sliders,
  Sparkles,
  Square,
  Upload,
  Wand2,
} from 'lucide-react';

interface MediaStudioViewProps {
  isAdmin?: boolean;
  adminEmail?: string;
  adminUid?: string;
  githubRepo: string;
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
  githubRepo,
  onToast,
}) => {
  const [tab, setTab] = useState<MediaTab>('photo');

  // Photo & Camera Studio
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

  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const screenRecorderRef = useRef<MediaRecorder | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  // Character Replace
  const [charVideoUrl, setCharVideoUrl] = useState('');
  const [targetPoint, setTargetPoint] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [charPrompt, setCharPrompt] = useState('Replace marked gameplay character with a futuristic cyber samurai in bright neon armor');
  const [charConsent, setCharConsent] = useState(false);
  const [charLoading, setCharLoading] = useState(false);
  const [charResult, setCharResult] = useState<{ message: string; script: string } | null>(null);
  const charCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Audio Studio
  const [audioFileName, setAudioFileName] = useState('');
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioStart, setAudioStart] = useState(0);
  const [audioEnd, setAudioEnd] = useState(10);
  const [normalizeAudio, setNormalizeAudio] = useState(true);
  const [noiseFilter, setNoiseFilter] = useState(true);
  const [mixGain, setMixGain] = useState(0.5);
  const [processedAudioUrl, setProcessedAudioUrl] = useState('');
  const [audioBusy, setAudioBusy] = useState(false);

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

  // Re-render photo canvas whenever photo or controls change
  useEffect(() => {
    if (!photoSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImageRef.current = img;
      renderPhotoCanvas(img);
    };
    img.src = photoSrc;
  }, [photoSrc, brightness, contrast, saturation, grayscale, cropPreset, resizeMaxWidth, removeBgTolerance, posterTitle]);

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
      // Sample top-left pixel as backdrop key
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];
      const thresh = removeBgTolerance * 2.4;
      for (let i = 0; i < data.length; i += 4) {
        const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
        if (dist < thresh) {
          data[i + 3] = 0;
        }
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

  const handleExportPhoto = (format: 'image/png' | 'image/jpeg') => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const url = canvas.toDataURL(format, 0.92);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bnx_edited_photo.${ext}`;
    a.click();
    onToast(`ফটো এক্সপোর্ট সম্পন্ন (${ext.toUpperCase()})`);
  };

  const handleStartScreenRecording = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onToast('এই ব্রাউজারে স্ক্রিন রেকর্ড সাপোর্ট নেই।');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      screenStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm',
      });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        setScreenBlobUrl(URL.createObjectURL(blob));
        setScreenRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        onToast('স্ক্রিন রেকর্ডিং প্রস্তুত হয়েছে');
      };
      screenRecorderRef.current = rec;
      rec.start();
      setScreenRecording(true);
    } catch {
      onToast('স্ক্রিন শেয়ার/রেকর্ডিং বাতিল হয়েছে।');
    }
  };

  const handleExportTrimmedVideo = async () => {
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

      onToast('ভিডিও ট্রিম/রেন্ডার সম্পন্ন হয়েছে');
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
        body: JSON.stringify(
          isAdmin ? { repo: githubRepo, adminEmail, adminUid } : {}
        ),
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

  const handleLoadCharacterVideo = (file: File) => {
    const url = URL.createObjectURL(file);
    setCharVideoUrl(url);
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.onloadeddata = () => {
      v.currentTime = 0.1;
    };
    v.onseeked = () => {
      const canvas = charCanvasRef.current;
      if (!canvas) return;
      canvas.width = Math.min(720, v.videoWidth || 640);
      canvas.height = Math.round(canvas.width * ((v.videoHeight || 360) / Math.max(1, v.videoWidth || 640)));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        drawTargetMarker(ctx, canvas.width * targetPoint.x, canvas.height * targetPoint.y);
      }
    };
  };

  const drawTargetMarker = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleCharacterCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = charCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTargetPoint({ x: nx, y: ny });

    if (charVideoUrl) {
      const v = document.createElement('video');
      v.src = charVideoUrl;
      v.muted = true;
      v.onloadeddata = () => {
        v.currentTime = 0.1;
      };
      v.onseeked = () => {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          drawTargetMarker(ctx, nx * canvas.width, ny * canvas.height);
        }
      };
    }
  };

  const handleRunCharacterReplace = async () => {
    setCharLoading(true);
    try {
      const res = await fetch('/api/ai/character-replace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'gameplay',
          prompt: charPrompt,
          targetPoint,
          durationSec: 5,
          consentConfirmed: charConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setCharResult({ message: data.message, script: data.script });
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Character replace ব্যর্থ হয়েছে');
    } finally {
      setCharLoading(false);
    }
  };

  const handleLoadPrimaryAudio = async (file: File) => {
    setAudioBusy(true);
    setProcessedAudioUrl('');
    try {
      const buf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Studio Header & Mode Tabs */}
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              BNX Media &amp; Camera Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ফটো এডিটর, ক্যামেরা ক্যাপচার, ভিডিও ট্রিম ও স্ক্রিন রেকর্ড, অডিও স্টুডিও এবং গেমপ্লে ক্যারেক্টার রিপ্লেস।
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:flex">
            {[
              { id: 'photo' as const, label: 'Photo & Cam', icon: <ImageIcon className="h-3.5 w-3.5" /> },
              { id: 'video' as const, label: 'Video & Screen', icon: <Film className="h-3.5 w-3.5" /> },
              { id: 'character' as const, label: 'Char Replace', icon: <Wand2 className="h-3.5 w-3.5" /> },
              { id: 'audio' as const, label: 'Audio Studio', icon: <Music2 className="h-3.5 w-3.5" /> },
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

      {/* PHOTO & CAMERA STUDIO */}
      {tab === 'photo' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white hover:bg-cyan-500">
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Open Camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 text-xs font-bold text-rose-500"
                  >
                    Close Camera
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

            <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100/80 p-2 dark:border-slate-800 dark:bg-slate-950/70">
              {photoSrc ? (
                <canvas ref={photoCanvasRef} className="max-h-[420px] max-w-full rounded-xl" />
              ) : (
                <div className="text-center text-xs text-slate-500 dark:text-slate-400">
                  এডিট, ক্রপ, ব্যাকগ্রাউন্ড রিমুভ বা পোস্টার বানাতে একটি ফটো বেছে নিন বা ক্যামেরা দিয়ে ছবি তুলুন।
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-5">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Sliders className="h-4 w-4 text-cyan-500" />
              Adjustments, Crop &amp; Export
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(['original', '1:1', '16:9', '9:16'] as CropPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCropPreset(p)}
                  className={`min-h-[34px] rounded-xl text-xs font-bold ${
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
                  <span className="font-mono">{s.val}%</span>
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
                <span className="font-mono">{removeBgTolerance}</span>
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
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">Max Width (px)</label>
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

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!photoSrc}
                onClick={() => handleExportPhoto('image/png')}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-xs font-bold text-white disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                Save PNG
              </button>
              <button
                type="button"
                disabled={!photoSrc}
                onClick={() => handleExportPhoto('image/jpeg')}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-xs font-bold disabled:opacity-45 dark:border-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Save JPG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIDEO & SCREEN CAPTURE STUDIO */}
      {tab === 'video' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold">ভিডিও ট্রিম, ফিল্টার, কম্প্রেস ও স্ক্রিন রেকর্ডার</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  প্রসেস শুরু করার আগে ফাইলের সাইজ ও আনুমানিক সময় এখানে দেখানো হবে। বড় MP4 কাজের জন্য GitHub Actions FFmpeg ব্যবহার করুন।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-bold text-white">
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3.5 text-xs font-bold text-indigo-600 dark:text-indigo-300"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Record Screen
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => screenRecorderRef.current?.stop()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop Screen Rec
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
                      <strong>{videoFileInfo.durationSec}s</strong> · আনুমানিক প্রসেসিং সময়:{' '}
                      <strong>~{Math.max(2, Math.round((trimEnd - trimStart) / videoSpeed))}s</strong>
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
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Scissors className="h-4 w-4" />
                    {exportingVideo ? 'রেন্ডার হচ্ছে…' : 'Render Trimmed Clip (.webm)'}
                  </button>

                  {exportedVideoUrl && (
                    <a
                      href={exportedVideoUrl}
                      download="bnx_trimmed_video.webm"
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                      Download Rendered Video
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-sm font-bold">Heavy GitHub Actions FFmpeg Pipeline</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  বড় ভিডিও কম্প্রেশন, MP4 ট্রিম বা অডিও আলাদা করতে সেন্ট্রাল <code className="font-mono">apk-factory</code> GitHub Actions-এ FFmpeg ওয়ার্কফ্লো যুক্ত করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateFfmpegWorkflow}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-xs font-bold text-cyan-700 dark:text-cyan-300"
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

      {/* CHARACTER REPLACE STUDIO (GAMEPLAY / PERMITTED CONTENT) */}
      {tab === 'character' && (
        <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>সতর্কতা ও নীতিমালা:</strong> এই ফিচার শুধুমাত্র গেমপ্লে (যেমন Free Fire/অনুমোদিত স্ক্রিন রেকর্ড) বা নিজের ভিডিওর ক্যারেক্টার পরিবর্তনের জন্য। বাস্তব ব্যক্তির অনুমতিহীন ডিপফেক বা প্রতারণামূলক ভিডিও তৈরি অনুমোদিত নয়। প্রথমবার ৫ সেকেন্ডের শর্ট প্রিভিউ ক্লিপে টেস্ট করুন।
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <label className="mb-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white">
                <Upload className="h-3.5 w-3.5" />
                Load Gameplay Clip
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

              <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/90 p-2 dark:border-slate-800">
                {charVideoUrl ? (
                  <canvas
                    ref={charCanvasRef}
                    onClick={handleCharacterCanvasClick}
                    className="max-w-full cursor-crosshair rounded-xl"
                  />
                ) : (
                  <p className="px-4 text-center text-xs text-slate-400">
                    প্রথম ফ্রেমে লক্ষ্য ক্যারেক্টার ক্লিক করে চিহ্নিত করতে গেমপ্লে ভিডিও আপলোড করুন।
                  </p>
                )}
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                Marked point: x={targetPoint.x.toFixed(2)}, y={targetPoint.y.toFixed(2)} (ছবিতে ক্লিক করে পরিবর্তন করুন)
              </p>
            </div>

            <div className="space-y-3 lg:col-span-6">
              <div>
                <label className="mb-1 block text-xs font-semibold">নতুন ক্যারেক্টার বর্ণনা</label>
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
                disabled={charLoading}
                onClick={handleRunCharacterReplace}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 text-xs font-bold text-white disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4" />
                {charLoading ? 'পাইপলাইন প্রস্তুত হচ্ছে…' : 'Prepare 5s Character Replace Pipeline'}
              </button>

              {charResult && (
                <div className="space-y-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-3">
                  <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
                    <span>{charResult.message}</span>
                  </div>
                  <pre className="max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                    {charResult.script}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SOUND / AUDIO STUDIO */}
      {tab === 'audio' && (
        <div className="rounded-3xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
          <h3 className="font-display text-base font-bold">অডিও স্টুডিও (Trim, Noise Filter, Normalize, Mix &amp; Extract)</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            অডিও ফাইল বা সরাসরি ভিডিও ফাইল আপলোড করে অডিও আলাদা করুন, নয়েজ ফিল্টার ও ভলিউম নর্মালাইজ করে WAV ডাউনলোড করুন।
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-pink-600 px-3.5 text-xs font-bold text-white">
              <Upload className="h-3.5 w-3.5" />
              Load Audio or Video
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
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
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
                  <label className="mb-1 block text-xs font-semibold">Mix Volume ({Math.round(mixGain * 100)}%)</label>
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
                  Background Noise Filter (Bandpass)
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
      )}
    </div>
  );
};
