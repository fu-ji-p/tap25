/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { APP_NAME } from './src/config.ts';

declare const process: { env: Record<string, string | undefined> };

/** GitHub Pages のサブパス（例 /tap25/）。未指定ならローカル開発用に "/" */
function resolveBase(raw: string | undefined): string {
  if (!raw || raw === '/') return '/';
  let b = raw.trim();
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b += '/';
  return b;
}

const base = resolveBase(process.env.BASE_PATH);

/** index.html の %APP_NAME% を config.ts のアプリ名に置き換える */
const appName = (): Plugin => ({
  name: 'tap25-app-name',
  transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', APP_NAME),
});

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    appName(),
    VitePWA({
      // 新しい版を公開したら、次の起動時に自動で入れ替える
      registerType: 'autoUpdate',
      injectRegister: false, // src/main.ts で registerSW を呼ぶ
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: '5×5 の ボタンを タッチして あそぶ のうトレ ゲーム',
        lang: 'ja',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#0a1324',
        theme_color: '#1f3a68',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // dict/*.txt・*.tsv は ばくだんしりとりの辞書（オフラインでも遊べるようにキャッシュする）
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,txt,tsv}'],
        globIgnores: ['**/LICENSE-*.txt'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true, // 古い版のキャッシュを消す
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
