// Builds the standalone Phoenix recovery demo: one HTML file with every script, style and font inside, so it opens
// with a double click (file://), where a browser refuses module scripts and separate files.
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const { version } = JSON.parse(readFileSync(path('./package.json'), 'utf8'));

const oneFile = {
  name: 'one-file',
  enforce: 'post',
  generateBundle(options, bundle) {
    const page = bundle['index.html'];
    const files = Object.values(bundle).filter((f) => f !== page);
    const css = files.filter((f) => f.fileName.endsWith('.css')).map((f) => f.source);
    const js = files.filter((f) => f.type === 'chunk').map((f) => f.code.replaceAll('</script', '<\\/script'));
    for (const f of files) delete bundle[f.fileName];
    page.fileName = 'phoenix-recovery-demo.html';
    page.source = page.source
      .replace(/\s*<(script type="module"|link rel="stylesheet")[^>]*>(<\/script>)?/g, '')
      .replace('</head>', () => `<style>${css.join('\n')}</style></head>`)
      .replace('</body>', () => `<script>${js.join('\n')}</script></body>`);
  },
};

export default defineConfig({
  root: path('./src/demo/phoenix-recovery'),
  publicDir: false,
  plugins: [vue(), oneFile],
  define: { 'import.meta.env.VITE_DEMO': '"1"', __APP_VERSION__: JSON.stringify(version) },
  build: {
    outDir: path('./dist-phoenix-demo'),
    emptyOutDir: true,
    assetsInlineLimit: Infinity,
    chunkSizeWarningLimit: 8000,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
  },
});
