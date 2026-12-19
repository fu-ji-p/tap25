/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

declare const process: { env: Record<string, string | undefined> };

/** GitHub Pages のサブパス。未指定ならローカル開発用に "/" */
function resolveBase(raw: string | undefined): string {
  if (!raw || raw === '/') return '/';
  let b = raw.trim();
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b += '/';
  return b;
}

const base = resolveBase(process.env.BASE_PATH);

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
