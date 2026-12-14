import type { WatermarkSettings } from '../types';

function shortStamp(uid?: string): string {
  const clean = (uid || 'BNX').replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 6) || 'BNX').toUpperCase();
}

/**
 * Bakes multi-layer anti-tamper watermark directly into canvas pixels:
 * 1) Tiled diagonal watermark across the frame so simple cropping cannot remove it.
 * 2) Corner cryptographic stamp pill baked into pixels.
 */
export function bakeWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
  userUid?: string
): void {
  if (!settings.enabled && !settings.lockTamper) return;
  const label = (settings.text || 'BNX AI STUDIO').trim().slice(0, 32) || 'BNX AI STUDIO';
  const uidTag = shortStamp(userUid);
  const fullStamp = `${label} · ${uidTag}`;
  const baseAlpha = Math.min(0.65, Math.max(0.12, settings.opacity || 0.24));

  ctx.save();
  const diagFontSize = Math.max(12, Math.round(Math.min(width, height) * 0.032));
  ctx.font = `700 ${diagFontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (settings.lockTamper) {
    // Diagonal repeating lattice
    const stepX = Math.max(180, Math.round(width * 0.36));
    const stepY = Math.max(120, Math.round(height * 0.28));
    for (let y = -height * 0.2; y < height * 1.2; y += stepY) {
      for (let x = -width * 0.2; x < width * 1.2; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.42);
        ctx.fillStyle = `rgba(255, 255, 255, ${baseAlpha * 0.72})`;
        ctx.strokeStyle = `rgba(7, 11, 20, ${baseAlpha * 0.55})`;
        ctx.lineWidth = Math.max(1, diagFontSize * 0.08);
        ctx.strokeText(fullStamp, 0, 0);
        ctx.fillText(fullStamp, 0, 0);
        ctx.restore();
      }
    }
  }

  // Bottom-right corner stamp baked directly into pixel buffer
  const badgeFontSize = Math.max(11, Math.round(Math.min(width, height) * 0.026));
  ctx.font = `700 ${badgeFontSize}px monospace`;
  const textWidth = ctx.measureText(fullStamp).width;
  const padX = Math.max(10, Math.round(badgeFontSize * 0.8));
  const padY = Math.max(6, Math.round(badgeFontSize * 0.45));
  const boxW = Math.min(width - 16, textWidth + padX * 2);
  const boxH = badgeFontSize + padY * 2;
  const bx = Math.max(8, width - boxW - 12);
  const by = Math.max(8, height - boxH - 12);

  ctx.fillStyle = `rgba(7, 11, 20, ${Math.min(0.78, baseAlpha + 0.35)})`;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = `rgba(34, 211, 238, ${Math.min(0.8, baseAlpha + 0.3)})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.fillStyle = `rgba(248, 250, 252, ${Math.min(0.95, baseAlpha + 0.62)})`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fullStamp, bx + boxW / 2, by + boxH / 2, boxW - 8);
  ctx.restore();
}

export function embedWatermarkInHtml(
  html: string,
  settings: WatermarkSettings,
  userUid?: string
): string {
  if (!settings.enabled && !settings.lockTamper) return html;
  const label = (settings.text || 'BNX AI STUDIO').trim().slice(0, 40) || 'BNX AI STUDIO';
  const uidTag = shortStamp(userUid);
  const watermarkTag = `\n<!-- Protected Watermark: ${label} | ID:${uidTag} -->\n<div data-bnx-watermark="locked" style="position:fixed;right:10px;bottom:10px;z-index:99999;pointer-events:none;font:700 11px/1.2 monospace;padding:5px 9px;border-radius:8px;background:rgba(7,11,20,0.72);color:#e2e8f0;border:1px solid rgba(34,211,238,0.45);user-select:none;">${label} · ${uidTag}</div>\n`;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${watermarkTag}</body>`);
  }
  return `${html}${watermarkTag}`;
}
