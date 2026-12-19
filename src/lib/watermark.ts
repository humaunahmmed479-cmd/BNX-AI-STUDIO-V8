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
  if (!settings || settings.enabled === false) return;

  const rawLabel = (settings.text || '').trim();
  const signature =
    !rawLabel || /^bnx\s+ai\s+studio$/i.test(rawLabel)
      ? 'By BNX'
      : rawLabel.slice(0, 32);

  const fontSize = Math.max(12, Math.round(Math.min(width, height) * 0.023));
  const margin = Math.max(12, Math.round(Math.min(width, height) * 0.022));

  ctx.save();
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.35));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
  const alpha = Math.min(0.92, Math.max(0.55, (settings.opacity || 0.24) + 0.5));
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.fillText(signature, width - margin, height - margin);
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
