import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('reactflow') || id.includes('@dagrejs')) return 'flow';
          if (id.includes('html-to-image')) return 'export';
          if (id.includes('motion') || id.includes('framer')) return 'motion';
          // only the statically-imported core libs go in vendor; everything else
          // (notably the dynamically-imported mermaid) is left to Rollup so it
          // lands in its own async chunk and is NOT in the initial bundle.
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|lucide-react|clsx|tailwind-merge)[\\/]/.test(id)) {
            return 'vendor';
          }
          return undefined;
        },
      },
    },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
});
