import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { parseFacultyProfileHtml, isValidFacultySlug } from './src/utils/facultyProfileParser';

function facultyProfileDevPlugin(): Plugin {
  const middleware = async (req: any, res: any, next: any) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/api/faculty-profile')) return next();
    const parsed = new URL(reqUrl, 'http://localhost');
    const slug = (parsed.searchParams.get('slug') || '').trim().toLowerCase();
    if (!isValidFacultySlug(slug)) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ ok: false, error: 'Invalid faculty slug' }));
    }
    try {
      const response = await fetch(`https://www.srmist.edu.in/faculty/${slug}/`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!response.ok) {
        res.statusCode = response.status === 404 ? 404 : 502;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ ok: false, status: response.status }));
      }
      const html = await response.text();
      const profile = parseFacultyProfileHtml(html);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ ok: true, slug, profile }));
    } catch (err: any) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ ok: false, error: err?.message || 'Fetch error' }));
    }
  };
  return {
    name: 'faculty-profile-dev-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

const proxyConfig = {
  target: 'https://api.campusweb.in',
  changeOrigin: true,
  secure: true,
  cookieDomainRewrite: '',
  headers: {
    'Origin': 'https://campusweb.in',
    'Referer': 'https://campusweb.in/',
    'X-Client': 'web',
    'X-Device-Platform': 'Windows',
    'X-Device-Name': 'Chrome',
    'X-Device-Model': 'Chrome 130.0.0.0',
    'X-App-Version': '2026.10.08-sessions.3'
  }
};

const pyqProxyConfig = {
  target: 'https://srm-pyq-api.onrender.com',
  changeOrigin: true,
  secure: true,
  rewrite: (path: string) => path.replace(/^\/api\/pyq/, '')
};

const noCacheHeaders = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0'
};

export default defineConfig({
  plugins: [react(), facultyProfileDevPlugin()],
  server: {
    port: 5173,
    host: true,
    headers: noCacheHeaders,
    proxy: {
      '/api/pyq': pyqProxyConfig,
      '/api': proxyConfig
    }
  },
  preview: {
    port: 5173,
    host: true,
    headers: noCacheHeaders,
    proxy: {
      '/api/pyq': pyqProxyConfig,
      '/api': proxyConfig
    }
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('facultyDirectory')) {
            return 'faculty-directory';
          }
          if (id.includes('node_modules/framer-motion')) {
            return 'vendor-framer';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-lucide';
          }
        }
      }
    }
  },
  test: {
    globals: true,
    environment: 'node'
  }
});
