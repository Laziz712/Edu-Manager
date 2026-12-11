import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets and @vladmandic/face-api models into dist/ so
      // root-relative URLs like "/face-models/..." resolve in production/Vercel builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          const faceModelSrc = path.resolve(__dirname, 'node_modules/@vladmandic/face-api/model');
          const faceModelDist = path.resolve(distDir, 'face-models');
          if (fs.existsSync(distDir) && fs.existsSync(faceModelSrc)) {
            fs.mkdirSync(faceModelDist, {recursive: true});
            const neededPrefixes = [
              'tiny_face_detector_model',
              'ssd_mobilenetv1_model',
              'face_landmark_68_model',
              'face_recognition_model',
            ];
            for (const file of fs.readdirSync(faceModelSrc)) {
              if (neededPrefixes.some((p) => file.startsWith(p))) {
                fs.copyFileSync(path.join(faceModelSrc, file), path.join(faceModelDist, file));
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
