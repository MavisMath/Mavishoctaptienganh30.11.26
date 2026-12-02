import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function loadLocalGeminiKey(rootDir, mode) {
  // Always load env files without VITE_ restriction on the Node server side only
  const env = loadEnv(mode, rootDir, '');
  let key = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';

  // Hot-read .env.local so editing .env.local locally takes effect immediately without restarting dev server
  const envLocalPath = path.join(rootDir, '.env.local');
  if (fs.existsSync(envLocalPath)) {
    try {
      const content = fs.readFileSync(envLocalPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const k = trimmed.slice(0, eqIdx).trim();
        let v = trimmed.slice(eqIdx + 1).trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1);
        }
        if (k === 'GEMINI_API_KEY') {
          key = v;
        }
      }
    } catch {
      // Fallback to previously loaded env
    }
  }

  return key;
}

function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Dữ liệu gửi lên quá lớn (vượt quá 15MB). Hãy giảm số lượng ảnh và thử lại.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Dữ liệu JSON gửi lên /api/gemini không hợp lệ.'));
      }
    });

    req.on('error', reject);
  });
}

function mavisLocalApiPlugin(mode) {
  const rootDir = process.cwd();

  return {
    name: 'mavis-local-vercel-api',
    configureServer(server) {
      server.middlewares.use('/api/gemini', async (req, res) => {
        try {
          // Sync GEMINI_API_KEY from .env.local into Node process.env (never exposed to browser)
          const localKey = loadLocalGeminiKey(rootDir, mode);
          if (localKey) {
            process.env.GEMINI_API_KEY = localKey;
          } else {
            delete process.env.GEMINI_API_KEY;
          }

          if (req.method === 'POST') {
            req.body = await readJsonBody(req);
          }

          // Express/Vercel-compatible response helpers
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (data) => {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(data));
            return res;
          };

          const mod = await server.ssrLoadModule('/api/gemini.js');
          const handler = mod.default;
          await handler(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: 'LOCAL_API_ERROR',
              message: err?.message || 'Lỗi máy chủ cục bộ /api/gemini.',
            })
          );
        }
      });

      server.middlewares.use('/api/daily-status', async (req, res) => {
        try {
          if (req.method === 'POST') {
            req.body = await readJsonBody(req, 1024 * 1024);
          }

          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (data) => {
            if (!res.headersSent) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(data));
            return res;
          };

          const mod = await server.ssrLoadModule('/api/daily-status.js');
          const handler = mod.default;
          await handler(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('LOCKED');
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), mavisLocalApiPlugin(mode)],
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('pdfjs-dist')) return 'vendor-pdf';
          if (id.includes('mammoth') || id.includes('jszip')) return 'vendor-docx';
          if (id.includes('firebase')) return 'vendor-firebase';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('react-dom') || id.includes('react/')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
}));
