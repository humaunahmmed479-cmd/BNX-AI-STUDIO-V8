import type { WatermarkSettings } from '../types';

function shortStamp(uid?: string): string {
  const clean = (uid || 'BNX').replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 6) || 'BNX').toUpperCase();
}

function encodeUtf8Base64(input: string): string {
  try {
    const bytes = new TextEncoder().encode(input);
    let bin = '';
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin);
  } catch {
    return btoa('BNX AI STUDIO');
  }
}

/**
 * Bakes a clean, minimalist corner signature directly into generated image pixels
 * without obstructing the photo with heavy boxes or diagonal lattices.
 */
export function bakeWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
  _userUid?: string
): void {
  if (settings && settings.enabled === false) return;

  const rawLabel = (settings?.text || '').trim();
  const signature =
    !rawLabel || /^by\s*bnx$/i.test(rawLabel)
      ? 'BNX AI STUDIO'
      : rawLabel.slice(0, 32).toUpperCase();

  const minSide = Math.min(width, height);
  const fontSize = Math.max(11, Math.round(minSide * 0.022));
  const padX = Math.max(12, Math.round(fontSize * 0.9));
  const padY = Math.max(6, Math.round(fontSize * 0.48));
  const margin = Math.max(10, Math.round(minSide * 0.018));

  ctx.save();
  ctx.font = `800 ${fontSize}px "JetBrains Mono", "Plus Jakarta Sans", -apple-system, sans-serif`;
  const textWidth = ctx.measureText(signature).width;
  const pillW = Math.round(textWidth + padX * 2 + Math.round(fontSize * 0.7));
  const pillH = Math.round(fontSize + padY * 2);
  const x = width - margin - pillW;
  const y = height - margin - pillH;
  const r = Math.min(10, Math.round(pillH * 0.36));

  // Sleek dark translucent backdrop pill neatly covering any generic bottom-right provider tag
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + pillW - r, y);
  ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + r);
  ctx.lineTo(x + pillW, y + pillH - r);
  ctx.quadraticCurveTo(x + pillW, y + pillH, x + pillW - r, y + pillH);
  ctx.lineTo(x + r, y + pillH);
  ctx.quadraticCurveTo(x, y + pillH, x, y + pillH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  const bgGrad = ctx.createLinearGradient(x, y, x + pillW, y + pillH);
  bgGrad.addColorStop(0, 'rgba(6, 10, 22, 0.84)');
  bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.90)');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Subtle cyberpunk cyan-violet border
  const borderGrad = ctx.createLinearGradient(x, y, x + pillW, y + pillH);
  borderGrad.addColorStop(0, 'rgba(34, 211, 238, 0.82)');
  borderGrad.addColorStop(1, 'rgba(168, 85, 247, 0.72)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
  ctx.stroke();

  // Small cyan status dot
  const dotR = Math.max(2.5, fontSize * 0.2);
  ctx.beginPath();
  ctx.arc(x + padX * 0.72, y + pillH / 2, dotR, 0, Math.PI * 2);
  ctx.fillStyle = '#22d3ee';
  ctx.shadowColor = 'rgba(34, 211, 238, 0.85)';
  ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.4));
  ctx.fill();

  // Crisp BNX AI STUDIO signature text
  ctx.shadowColor = 'rgba(34, 211, 238, 0.38)';
  ctx.shadowBlur = Math.max(3, Math.round(fontSize * 0.25));
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.96)';
  ctx.fillText(signature, x + pillW - padX * 0.85, y + pillH / 2 + 0.5);
  ctx.restore();
}

/**
 * Composites the subtle corner signature onto an image DataURL/URL
 * before storing, previewing, sharing, or downloading.
 */
export async function bakeWatermarkOnImageDataUrl(
  imageDataUrl: string,
  settings: WatermarkSettings,
  userUid?: string
): Promise<string> {
  if (!imageDataUrl || typeof document === 'undefined') return imageDataUrl;
  if (settings && settings.enabled === false) return imageDataUrl;
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.max(1, img.naturalWidth || img.width || 1024);
        const h = Math.max(1, img.naturalHeight || img.height || 1024);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(imageDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        bakeWatermarkOnCanvas(
          ctx,
          w,
          h,
          { ...settings, enabled: settings?.enabled !== false, lockTamper: false },
          userUid
        );
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(imageDataUrl);
      }
    };
    img.onerror = () => resolve(imageDataUrl);
    img.src = imageDataUrl;
  });
}

/**
 * Injects a permanent, self-healing, obfuscated anti-tamper BNX AI STUDIO watermark
 * (corner badge + bottom footer bar + MutationObserver + interval guard) into HTML output.
 */
export function embedWatermarkInHtml(
  html: string,
  settings: WatermarkSettings,
  userUid?: string
): string {
  if (!html || typeof html !== 'string') return html;
  if (/data-bnx-wm-guard="1"/i.test(html)) return html;

  const label = (settings.text || 'BNX AI STUDIO').trim().slice(0, 40) || 'BNX AI STUDIO';
  const uidTag = shortStamp(userUid);
  const fullStamp = `${label} · ${uidTag}`;
  const b64Badge = encodeUtf8Base64(fullStamp);
  const b64Footer = encodeUtf8Base64(`Built & Protected by ${label} (${uidTag})`);

  const guardScript = `\n<!-- Protected Watermark: ${label} | ID:${uidTag} -->\n<script data-bnx-wm-guard="1">(function(){var b=function(s){try{return decodeURIComponent(escape(atob(s)));}catch(_){return atob(s);}},t1=b("${b64Badge}"),t2=b("${b64Footer}");function ensure(){try{var root=document.body||document.documentElement;if(!root)return;var badge=document.getElementById("bnx-wm-locked");if(!badge){badge=document.createElement("div");badge.id="bnx-wm-locked";badge.setAttribute("data-bnx-watermark","locked");root.appendChild(badge);}badge.textContent=t1;badge.setAttribute("style","position:fixed!important;right:10px!important;bottom:34px!important;z-index:2147483647!important;pointer-events:none!important;display:inline-flex!important;visibility:visible!important;opacity:0.94!important;font:700 11px/1.2 monospace!important;padding:5px 10px!important;border-radius:8px!important;background:rgba(7,11,20,0.82)!important;color:#f8fafc!important;border:1px solid rgba(34,211,238,0.55)!important;user-select:none!important;box-shadow:0 4px 14px rgba(0,0,0,0.35)!important;");var bar=document.getElementById("bnx-wm-footer");if(!bar){bar=document.createElement("div");bar.id="bnx-wm-footer";bar.setAttribute("data-bnx-watermark","footer");root.appendChild(bar);}bar.textContent=t2;bar.setAttribute("style","position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:2147483646!important;pointer-events:none!important;display:flex!important;align-items:center!important;justify-content:center!important;visibility:visible!important;opacity:0.92!important;height:24px!important;font:700 10px/1 monospace!important;letter-spacing:0.06em!important;background:rgba(7,11,20,0.88)!important;color:#67e8f9!important;border-top:1px solid rgba(34,211,238,0.35)!important;user-select:none!important;");}catch(_){}}if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",ensure);}else{ensure();}try{new MutationObserver(ensure).observe(document.documentElement,{childList:true,subtree:true,attributes:true});}catch(_){}setInterval(ensure,1800);})();</script>\n`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${guardScript}</body>`);
  }
  return `${html}${guardScript}`;
}
