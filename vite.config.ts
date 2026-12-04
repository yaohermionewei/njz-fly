import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { SONG_LIBRARY } from './components/songLibrary';

function songAudio(xiaohongshu: boolean): Plugin {
  const audioModule = 'virtual:njz-song-audio';
  const startupModule = 'virtual:njz-xhs-startup';
  const songs = xiaohongshu ? SONG_LIBRARY.filter(song => 'board' in song) : SONG_LIBRARY;
  return {
    name: 'njz-song-audio',
    resolveId(id) {
      if (id === audioModule || id === startupModule) return '\0' + id;
    },
    load(id) {
      if (id === '\0' + startupModule) {
        return xiaohongshu ? 'import "/components/xhsCompatibility.ts";' : '';
      }
      if (id !== '\0' + audioModule) return;
      const imports: string[] = [];
      const sources = songs.map(({ id: songId, file }, index) => {
        if (xiaohongshu) {
          // The container accepts classic JS but its file allowlist excludes M4A.
          const audio = readFileSync(new URL('./songs/' + file, import.meta.url)).toString('base64');
          return JSON.stringify(songId) + ':' + JSON.stringify('data:audio/mp4;base64,' + audio);
        }
        imports.push('import track' + index + ' from ' + JSON.stringify('/songs/' + file) + ';');
        return JSON.stringify(songId) + ':track' + index;
      });
      return imports.join('\n') + '\nexport default {' + sources.join(',') + '}';
    },
  };
}

function classicMiniToolEntry(): Plugin {
  return {
    name: 'njz-classic-mini-tool-entry',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(/type="module"\s+crossorigin\s+src=/, 'defer src=')
          .replace(/\s*<link rel="manifest"[^>]*>/, '');
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const xiaohongshu = mode === 'xiaohongshu';
  return {
    base: xiaohongshu ? './' : '/',
    server: { port: 3000, host: '0.0.0.0' },
    plugins: [react(), songAudio(xiaohongshu), ...(xiaohongshu ? [classicMiniToolEntry()] : [])],
    resolve: xiaohongshu ? {
      // The container always provides window and prohibits dynamic code evaluation.
      alias: [{ find: /^(?:\.\/|\.\.\/internals\/)global-this$/, replacement: fileURLToPath(new URL('./components/xhsBrowserGlobal.cjs', import.meta.url)) }],
    } : undefined,
    build: xiaohongshu ? {
      target: ['es2017', 'chrome61'],
      cssTarget: 'chrome61',
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: 0,
      rollupOptions: { output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'assets/[name]-[hash][extname]' } },
    } : undefined,
  };
});
