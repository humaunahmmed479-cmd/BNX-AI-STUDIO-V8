import { embedWatermarkInHtml } from './watermark';

export interface ExtractedArtifact {
  id: string;
  filename: string;
  lang: string;
  code: string;
  lineCount: number;
}

const EXT_TO_DEFAULT_NAME: Record<string, string> = {
  html: 'index.html',
  htm: 'index.html',
  css: 'style.css',
  scss: 'style.css',
  js: 'script.js',
  javascript: 'script.js',
  ts: 'app.ts',
  typescript: 'app.ts',
  tsx: 'App.tsx',
  jsx: 'App.jsx',
  kt: 'MainActivity.kt',
  kotlin: 'MainActivity.kt',
  java: 'MainActivity.java',
  xml: 'AndroidManifest.xml',
  gradle: 'build.gradle.kts',
  kts: 'build.gradle.kts',
  json: 'config.json',
  py: 'main.py',
  python: 'main.py',
  yml: 'workflow.yml',
  yaml: 'workflow.yml',
  sh: 'pipeline.sh',
  bash: 'pipeline.sh',
};

function inferFilenameFromContext(precedingText: string, firstCodeLine: string, lang: string, index: number): string {
  const safeLang = (lang || 'txt').toLowerCase();
  const tailLines = precedingText.split(/\r?\n/).slice(-3).join('\n');

  const markerMatch =
    /(?:===FILE:\s*([^\n=]+?)===|(?:file|path)\s*[:=]\s*`?([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)`?|\*\*([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)\*\*|`([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)`)/i.exec(
      tailLines
    );
  const candidateFromBefore =
    markerMatch?.[1] || markerMatch?.[2] || markerMatch?.[3] || markerMatch?.[4];
  if (candidateFromBefore && candidateFromBefore.trim().length <= 80) {
    return candidateFromBefore.trim().replace(/^\/+/, '');
  }

  const firstLineMatch =
    /^(?:\/\/|#|\/\*|<!--)\s*(?:file\s*[:=]\s*)?([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)/i.exec(
      firstCodeLine.trim()
    );
  if (firstLineMatch?.[1] && firstLineMatch[1].length <= 80) {
    return firstLineMatch[1].trim().replace(/^\/+/, '');
  }

  const base = EXT_TO_DEFAULT_NAME[safeLang] || `file_${index + 1}.${safeLang || 'txt'}`;
  if (index === 0) return base;
  const dot = base.lastIndexOf('.');
  if (dot > 0) {
    return `${base.slice(0, dot)}_${index + 1}${base.slice(dot)}`;
  }
  return `${base}_${index + 1}`;
}

export function extractArtifactsFromMarkdown(markdown: string): ExtractedArtifact[] {
  const out: ExtractedArtifact[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  const usedNames = new Set<string>();

  while ((match = regex.exec(markdown || '')) !== null) {
    const preceding = (markdown || '').slice(lastIndex, match.index);
    const lang = (match[1] || 'text').toLowerCase();
    const code = match[2].replace(/\s+$/, '');
    const firstLine = code.split(/\r?\n/)[0] || '';
    let filename = inferFilenameFromContext(preceding, firstLine, lang, idx);

    if (usedNames.has(filename)) {
      const dot = filename.lastIndexOf('.');
      filename =
        dot > 0
          ? `${filename.slice(0, dot)}_${idx + 1}${filename.slice(dot)}`
          : `${filename}_${idx + 1}`;
    }
    usedNames.add(filename);

    out.push({
      id: `art_${idx}_${filename.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      filename,
      lang,
      code,
      lineCount: code ? code.split(/\r?\n/).length : 0,
    });
    idx += 1;
    lastIndex = regex.lastIndex;
  }

  return out;
}

export function bundleHtmlArtifacts(
  artifacts: ExtractedArtifact[],
  fallbackHtml?: string
): string | null {
  const htmlArtifacts = artifacts.filter(
    (a) => a.lang === 'html' || a.lang === 'htm' || /\.html?$/i.test(a.filename)
  );
  const cssArtifacts = artifacts.filter(
    (a) => a.lang === 'css' || /\.css$/i.test(a.filename)
  );
  const jsArtifacts = artifacts.filter(
    (a) =>
      a.lang === 'js' ||
      a.lang === 'javascript' ||
      /\.js$/i.test(a.filename)
  );

  const primaryHtml = htmlArtifacts[0]?.code || fallbackHtml || '';
  if (!primaryHtml && cssArtifacts.length === 0 && jsArtifacts.length === 0) {
    return null;
  }

  let doc =
    primaryHtml ||
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BNX Studio Live Preview</title>
</head>
<body>
  <div id="app"></div>
</body>
</html>`;

  if (primaryHtml && !/<html[\s>]/i.test(doc) && !/<!doctype/i.test(doc)) {
    doc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BNX Studio Live Preview</title>
  <style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;}</style>
</head>
<body>
${doc}
</body>
</html>`;
  }

  // Strip external relative stylesheet/script links that correspond to bundled artifacts
  for (const css of cssArtifacts) {
    const escapedName = css.filename.split('/').pop()?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escapedName) {
      doc = doc.replace(
        new RegExp(`<link[^>]*href=["']\\.?/?${escapedName}["'][^>]*>`, 'gi'),
        ''
      );
    }
  }
  for (const js of jsArtifacts) {
    const escapedName = js.filename.split('/').pop()?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escapedName) {
      doc = doc.replace(
        new RegExp(`<script[^>]*src=["']\\.?/?${escapedName}["'][^>]*>\\s*</script>`, 'gi'),
        ''
      );
    }
  }

  const combinedCss = cssArtifacts.map((c) => `/* ${c.filename} */\n${c.code}`).join('\n\n');
  const combinedJs = jsArtifacts
    .map((j) => `// ${j.filename}\n${j.code.replace(/<\/script>/gi, '<\\/script>')}`)
    .join('\n\n');

  if (combinedCss) {
    const styleTag = `<style>\n${combinedCss}\n</style>`;
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${styleTag}\n</head>`);
    } else if (/<body[\s>]/i.test(doc)) {
      doc = doc.replace(/<body/i, `${styleTag}\n<body`);
    } else {
      doc = `${styleTag}\n${doc}`;
    }
  }

  if (combinedJs) {
    const scriptTag = `<script>\n${combinedJs}\n</script>`;
    if (/<\/body>/i.test(doc)) {
      doc = doc.replace(/<\/body>/i, `${scriptTag}\n</body>`);
    } else {
      doc = `${doc}\n${scriptTag}`;
    }
  }

  return embedWatermarkInHtml(doc, {
    enabled: true,
    text: 'BNX AI STUDIO',
    opacity: 0.24,
    lockTamper: true,
  });
}

export function extractProjectFilesMap(markdown: string): Record<string, string> {
  const artifacts = extractArtifactsFromMarkdown(markdown);
  const files: Record<string, string> = {};
  for (const art of artifacts.slice(0, 10)) {
    const safeKey = art.filename.replace(/[^a-zA-Z0-9_./-]/g, '_').slice(0, 80);
    if (safeKey && art.code) {
      files[safeKey] = art.code.slice(0, 16000);
    }
  }
  return files;
}
