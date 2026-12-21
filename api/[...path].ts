import { parseFacultyProfileHtml, isValidFacultySlug } from '../src/utils/facultyProfileParser.ts';

export const config = {
  runtime: 'edge',
};

export default async function handler(req: Request) {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Credentials': 'true',
      },
    });
  }

  const url = new URL(req.url);

  // 0. Live SRMIST Faculty Profile details (strict slug allowlist — zero SSRF)
  if (url.pathname === '/api/faculty-profile') {
    const slug = url.searchParams.get('slug') || '';
    if (!isValidFacultySlug(slug)) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid faculty slug' }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    try {
      const targetUrl = `https://www.srmist.edu.in/faculty/${slug.toLowerCase()}/`;
      const response = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      if (!response.ok) {
        return new Response(JSON.stringify({ ok: false, status: response.status }), {
          status: response.status === 404 ? 404 : 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      const html = await response.text();
      const profile = parseFacultyProfileHtml(html);

      return new Response(JSON.stringify({ ok: true, slug: slug.toLowerCase(), profile }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return new Response(JSON.stringify({ ok: false, error: message }), {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
  }

  // 1. Forward SRM PYQ API requests to https://srm-pyq-api.onrender.com
  if (url.pathname.startsWith('/api/pyq')) {
    const subpath = url.pathname.replace(/^\/api\/pyq/, '');
    const targetUrl = `https://srm-pyq-api.onrender.com${subpath}${url.search}`;
    try {
      const response = await fetch(targetUrl, {
        method: req.method,
        headers: {
          'Accept': 'application/json, text/plain, */*',
        },
      });

      const resHeaders = new Headers(response.headers);
      resHeaders.set('Access-Control-Allow-Origin', '*');
      resHeaders.set('Access-Control-Allow-Credentials', 'true');
      resHeaders.delete('content-encoding');

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: resHeaders,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return new Response(
        JSON.stringify({ code: 'PYQ_PROXY_ERROR', message: `PYQ Proxy gateway error: ${message}`, status: 'error' }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }
  }

  // 2. Forward path to CampusWeb API
  // url.pathname starts with /api/...
  const targetUrl = `https://api.campusweb.in${url.pathname}${url.search}`;

  // Clone headers and inject required CampusWeb origin/client headers
  const forwardHeaders = new Headers();
  req.headers.forEach((value, key) => {
    // Skip host and origin to avoid conflicts
    if (!['host', 'origin', 'referer'].includes(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  });

  forwardHeaders.set('Origin', 'https://campusweb.in');
  forwardHeaders.set('Referer', 'https://campusweb.in/');
  forwardHeaders.set('X-Client', 'web');
  forwardHeaders.set('X-Device-Platform', 'Windows');
  forwardHeaders.set('X-Device-Name', 'Chrome');
  forwardHeaders.set('X-Device-Model', 'Chrome 130.0.0.0');
  forwardHeaders.set('X-App-Version', '2026.10.08-sessions.3');
  forwardHeaders.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36');

  try {
    const response = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
    });

    const resHeaders = new Headers(response.headers);
    resHeaders.set('Access-Control-Allow-Origin', '*');
    resHeaders.set('Access-Control-Allow-Credentials', 'true');
    // Remove content-encoding if transferred
    resHeaders.delete('content-encoding');

    // Rewrite upstream Set-Cookie Domain attributes so sp_session binds to this origin
    const setCookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
    if (setCookies.length > 0) {
      resHeaders.delete('set-cookie');
      for (const cookie of setCookies) {
        resHeaders.append('set-cookie', cookie.replace(/;\s*Domain=[^;]*/gi, ''));
      }
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: resHeaders,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(
      JSON.stringify({ code: 'PROXY_ERROR', message: `Proxy gateway error: ${message}`, status: 'error' }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}
