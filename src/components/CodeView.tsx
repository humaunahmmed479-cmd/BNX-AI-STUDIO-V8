import React, { useState } from 'react';
import JSZip from 'jszip';
import { Code2, Download, Gamepad2, Play } from 'lucide-react';
import type { ChatTurn } from '../types';
import { CodeBlockCard } from './MarkdownRenderer';

interface CodeViewProps {
  turns: ChatTurn[];
  onPreviewHtml: (html: string) => void;
  onCopy: (text: string) => void;
}

const STARTER_2D_GAME_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>BNX 2D Arcade Game</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;touch-action:none}
  body{background:#050b16;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;height:100dvh;overflow:hidden}
  header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#0f172a;border-bottom:1px solid #1e293b;font-weight:700;font-size:14px}
  canvas{flex:1;width:100%;display:block;background:radial-gradient(circle at top,#0f2942,#050b16)}
</style>
</head>
<body>
<header><span>BNX 2D Star Runner</span><span id="score">Score: 0</span></header>
<canvas id="c"></canvas>
<script>
const c=document.getElementById('c'),x=c.getContext('2d'),sc=document.getElementById('score');
let w,h,px,py,score=0,orbs=[],hazards=[],t=0,over=false;
function resize(){w=c.width=c.clientWidth;h=c.height=c.clientHeight;px=w/2;py=h-60}
window.addEventListener('resize',resize);resize();
function move(cx){px=Math.max(20,Math.min(w-20,cx))}
c.addEventListener('pointermove',e=>move(e.clientX));
c.addEventListener('pointerdown',e=>{if(over){score=0;orbs=[];hazards=[];over=false}move(e.clientX)});
function loop(){
  t++;x.clearRect(0,0,w,h);
  if(!over){
    if(t%38===0)orbs.push({x:20+Math.random()*(w-40),y:-12,r:10,v:3.2+score*0.04});
    if(t%55===0)hazards.push({x:20+Math.random()*(w-40),y:-16,s:22,v:4+score*0.05});
    orbs=orbs.filter(o=>{o.y+=o.v;x.fillStyle='#22d3ee';x.beginPath();x.arc(o.x,o.y,o.r,0,7);x.fill();
      if(Math.hypot(o.x-px,o.y-py)<26){score+=1;sc.textContent='Score: '+score;return false}return o.y<h+20});
    hazards=hazards.filter(b=>{b.y+=b.v;x.fillStyle='#f43f5e';x.fillRect(b.x-b.s/2,b.y-b.s/2,b.s,b.s);
      if(Math.abs(b.x-px)<22&&Math.abs(b.y-py)<22)over=true;return b.y<h+30});
  }
  x.fillStyle='#34d399';x.beginPath();x.arc(px,py,16,0,7);x.fill();
  if(over){x.fillStyle='rgba(5,11,22,0.72)';x.fillRect(0,0,w,h);x.fillStyle='#fff';x.font='700 22px system-ui';x.textAlign='center';x.fillText('Game Over — Tap to Restart',w/2,h/2)}
  requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`;

export const CodeView: React.FC<CodeViewProps> = ({ turns, onPreviewHtml, onCopy }) => {
  const [exportingGodot, setExportingGodot] = useState(false);

  const blocks = React.useMemo(() => {
    const out: Array<{ lang: string; code: string; turnPrompt: string }> = [];
    const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
    for (const turn of turns) {
      let match: RegExpExecArray | null;
      while ((match = regex.exec(turn.response || '')) !== null) {
        out.push({
          lang: (match[1] || 'text').toLowerCase(),
          code: match[2].replace(/\s+$/, ''),
          turnPrompt: turn.prompt,
        });
      }
    }
    return out;
  }, [turns]);

  const handleDownloadGodotBundle = async () => {
    if (exportingGodot) return;
    setExportingGodot(true);
    try {
      const zip = new JSZip();
      zip.file(
        'project.godot',
        `; Engine configuration file.\nconfig_version=5\n\n[application]\nconfig/name="BNX Godot Game"\nrun/main_scene="res://main.tscn"\nconfig/features=PackedStringArray("4.2", "Mobile")\n\n[rendering]\nrenderer/rendering_method="mobile"\n`
      );
      zip.file(
        'main.gd',
        `extends Node2D\n\nvar score: int = 0\n\nfunc _ready() -> void:\n\tprint("BNX Godot Game Ready")\n\nfunc add_score(points: int) -> void:\n\tscore += points\n`
      );
      zip.file(
        'main.tscn',
        `[gd_scene load_steps=2 format=3]\n[ext_resource type="Script" path="res://main.gd" id="1"]\n[node name="Main" type="Node2D"]\nscript = ExtResource("1")\n`
      );
      zip.file(
        'export_presets.cfg',
        `[preset.0]\nname="Android"\nplatform="Android"\nrunnable=true\nexport_path="build/BNXGame.apk"\n\n[preset.0.options]\npackage/unique_name="com.bnx.godotgame"\nversion/code=1\nversion/name="1.0.0"\narchitectures/arm64-v8a=true\n`
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'BNX_Godot4_Android_Project.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    } finally {
      setExportingGodot(false);
    }
  };

  const gameStudioBar = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-500/30 bg-white/90 px-3.5 py-2.5 dark:bg-slate-900/85">
      <div className="flex items-center gap-2">
        <Gamepad2 className="h-4 w-4 text-cyan-500" />
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            2D/3D Game Studio &amp; Godot 4 Android Export
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            Instant playable HTML5 2D game or downloadable Godot 4 Android APK preset
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onPreviewHtml(STARTER_2D_GAME_HTML)}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-cyan-600 px-3 text-xs font-bold text-white hover:bg-cyan-500"
        >
          <Play className="h-3.5 w-3.5" />
          Run 2D Game
        </button>
        <button
          type="button"
          disabled={exportingGodot}
          onClick={() => void handleDownloadGodotBundle()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-indigo-500/45 bg-indigo-500/12 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-500/20 disabled:opacity-60 dark:text-indigo-300"
        >
          <Download className="h-3.5 w-3.5" />
          {exportingGodot ? 'Exporting…' : 'Godot 4 Android Bundle'}
        </button>
      </div>
    </div>
  );

  if (!blocks.length) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        {gameStudioBar}
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white/85 p-10 text-center dark:border-slate-800 dark:bg-slate-900/80">
          <Code2 className="mb-3 h-8 w-8 text-cyan-500" />
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            No Extracted Code Yet
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Generate Kotlin, Jetpack Compose, HTML5, Godot GDScript, or media pipeline scripts in Chat to inspect, copy, download, or live-preview them here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      {gameStudioBar}
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Extracted Code Blocks ({blocks.length})
        </h2>
      </div>
      {blocks.map((block, idx) => (
        <div key={idx}>
          <div className="mb-1 truncate text-xs text-slate-500 dark:text-slate-400">
            From: {block.turnPrompt}
          </div>
          <CodeBlockCard
            lang={block.lang}
            code={block.code}
            label={`${block.lang} #${idx + 1}`}
            onPreviewHtml={onPreviewHtml}
            onCopy={onCopy}
          />
        </div>
      ))}
    </div>
  );
};
