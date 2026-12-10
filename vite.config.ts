import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Dev 模式專用 Middleware：允許編輯器直接將關卡/Chunk JSON 寫回 src/data/。
 */
function devWriteJsonPlugin(): Plugin {
  return {
    name: 'dev-write-json',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/save-data', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
            filename?: string;
            data?: unknown;
          };
          const allowed = new Set(['stages.json', 'chunks.json']);
          if (!payload.filename || !allowed.has(payload.filename)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid filename' }));
            return;
          }
          const targetPath = path.resolve(process.cwd(), 'src/data', payload.filename);
          await fs.mkdir(path.dirname(targetPath), { recursive: true });
          await fs.writeFile(targetPath, JSON.stringify(payload.data, null, 2) + '\n', 'utf8');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, path: targetPath }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }));
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), devWriteJsonPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js') || id.includes('node_modules/@pixi')) {
            return 'pixi';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons';
          }
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules/zustand') ||
            id.includes('node_modules/zundo') ||
            id.includes('node_modules/zod')
          ) {
            return 'vendor';
          }
          return undefined;
        },
      },
    },
  },
});
