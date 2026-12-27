import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { devApi } from './scripts/dev-api.mjs';

// Semantic UI's stylesheet asks Google Fonts for Lato. The site doesn't load anything from third parties, so drop it.
const dropRemoteFont = {
  name: 'drop-remote-font',
  enforce: 'pre',
  transform: (code, id) => id.includes('semantic.min.css') ? code.replace(/@import url\(https:\/\/fonts[^)]*\);?/, '') : null,
};

export default defineConfig({
  plugins: [dropRemoteFont, react(), devApi()],
  // Fonts must stay as files: the site's security policy blocks inlined ones.
  build: { cssMinify: 'esbuild', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  test: { include: ['test/**/*.test.js'] },
});
