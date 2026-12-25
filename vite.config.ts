import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function computeBuildSeal(): string {
  const pkgPath = path.resolve(import.meta.dirname, 'package.json');
  const pkgRaw = fs.existsSync(pkgPath) ? fs.readFileSync(pkgPath, 'utf8') : 'bnx-ai-studio';
  const digest = crypto
    .createHash('sha256')
    .update(`BNX_AI_STUDIO::${pkgRaw.slice(0, 400)}::V7`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
  return `BNX_${digest}`;
}

export default defineConfig(() => {
  const buildSeal = computeBuildSeal();
  return {
    base: './',
    define: {
      __BNX_BUILD_SEAL__: JSON.stringify(buildSeal),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase')) return 'firebase_vendor';
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react_vendor';
            }
            if (id.includes('node_modules/lucide-react')) return 'ui_icons';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

