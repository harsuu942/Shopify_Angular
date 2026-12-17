const CSP = [
  "default-src 'self'",
  "script-src 'self' https://js.stripe.com 'sha256-FolqHnsZ7i86DtzUPJoOxxxr8LVmV7+a5qoDnMI3lVI='",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: data: blob:",
  "connect-src 'self' https://api.stripe.com https://places.googleapis.com https://api.postcodes.io",
  "frame-src https://js.stripe.com https://hooks.stripe.com https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

// Security headers for every response (pages, assets and API answers).
// CSP: scripts only from this site and Stripe; styles inline allowed (Angular component styles);
// images and banner videos may come from any https address because product images are supplier URLs.
const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Content-Security-Policy': CSP,
};

function withSecurityHeaders(response) {
  // Responses from fetch() are immutable, so copy before changing headers.
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  res.headers.set('X-Frame-Options', 'DENY');
  return res;
}

const worker = {
  async fetch(request, env, ctx) {
    return withSecurityHeaders(await worker.handle(request, env, ctx));
  },

  async handle(request, env) {
    const url = new URL(request.url);

    // First try serving product images directly from Cloudflare Assets
    if (url.pathname.startsWith('/api/product-images/') || url.pathname.startsWith('/product-images/')) {
      const filename = url.pathname.replace(/^\/api\/product-images\//, '').replace(/^\/product-images\//, '');
      const assetUrl = new URL(`/product-images/${filename}`, request.url);
      try {
        const assetResp = await env.ASSETS.fetch(new Request(assetUrl, request));
        const assetType = assetResp?.headers.get('content-type') || '';
        if (assetResp && assetResp.status === 200 && (assetType.startsWith('image/') || assetType.startsWith('application/pdf'))) {
          const res = new Response(assetResp.body, assetResp);
          res.headers.set('Access-Control-Allow-Origin', '*');
          return res;
        }
      } catch (_) {}

      // If not in static assets, proxy to Render Admin Backend (dynamic uploads) or Storefront Backend.
      // Banner videos (.mp4/.webm) are streamed in parts, so pass the browser's Range header through.
      const isVideo = /\.(mp4|webm)$/i.test(filename);
      const mediaHeaders = { 'Accept': isVideo ? 'video/*' : 'image/*' };
      const range = request.headers.get('Range');
      if (isVideo && range) mediaHeaders['Range'] = range;
      try {
        const adminImgUrl = `https://hearth-admin-backend.onrender.com/api/product-images/${filename}`;
        const resp = await fetch(adminImgUrl, { method: 'GET', headers: mediaHeaders });
        if (resp && (resp.status === 200 || resp.status === 206)) {
          const res = new Response(resp.body, resp);
          res.headers.set('Access-Control-Allow-Origin', '*');
          res.headers.set('Cache-Control', 'public, max-age=31536000');
          return res;
        }
      } catch (_) {}

      try {
        const shopImgUrl = `https://hearth-backend-0bbo.onrender.com/api/product-images/${filename}`;
        const resp2 = await fetch(shopImgUrl, { method: 'GET', headers: mediaHeaders });
        if (resp2 && (resp2.status === 200 || resp2.status === 206)) {
          const res2 = new Response(resp2.body, resp2);
          res2.headers.set('Access-Control-Allow-Origin', '*');
          res2.headers.set('Cache-Control', 'public, max-age=31536000');
          return res2;
        }
      } catch (_) {}
    }

    // Forward API and actuator requests to Render Backends
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/actuator/')) {
      const isNavRequest = url.pathname === '/api/cms/navigation' || url.pathname === '/api/navigation';
      const isBannerRequest = url.pathname === '/api/cms/banners' || url.pathname === '/api/banners';
      const isCampaignRequest = url.pathname === '/api/cms/campaigns';
      const isThemeRequest = url.pathname === '/api/cms/theme';

      let targetOrigin = 'https://hearth-backend-0bbo.onrender.com';
      let targetPath = url.pathname + url.search;

      if (isNavRequest) {
        targetOrigin = 'https://hearth-admin-backend.onrender.com';
        targetPath = '/api/internal/navigation';
      } else if (isBannerRequest) {
        targetOrigin = 'https://hearth-admin-backend.onrender.com';
        targetPath = '/api/internal/banners';
      } else if (isCampaignRequest) {
        targetOrigin = 'https://hearth-admin-backend.onrender.com';
        targetPath = '/api/internal/campaigns';
      } else if (isThemeRequest) {
        targetOrigin = 'https://hearth-admin-backend.onrender.com';
        targetPath = '/api/internal/theme';
      }

      let body = undefined;
      if (!['GET', 'HEAD'].includes(request.method)) {
        try {
          body = await request.arrayBuffer();
        } catch (_) {
          body = undefined;
        }
      }

      const forwardRequest = async (origin, path) => {
        const targetUrl = new URL(path, origin);
        const headers = new Headers(request.headers);
        headers.set('host', targetUrl.host);
        headers.set('x-forwarded-host', url.host);
        headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
        // Pass the visitor's own IP on, so the backend's per-visitor rate limit doesn't treat
        // every visitor as one client (the Worker's address).
        const clientIp = request.headers.get('cf-connecting-ip');
        if (clientIp) headers.set('x-forwarded-for', clientIp);
        // A visitor must never be able to claim to be the worker: drop these if sent from outside,
        // then add our own. EDGE_SECRET is a worker secret (wrangler secret put EDGE_SECRET) with the
        // same value as EDGE_SECRET on the Render service; it lets the server trust X-Client-IP.
        headers.delete('x-edge-secret');
        headers.delete('x-client-ip');
        if (env.EDGE_SECRET) {
          headers.set('x-edge-secret', env.EDGE_SECRET);
          if (clientIp) headers.set('x-client-ip', clientIp);
        }

        return fetch(targetUrl.toString(), {
          method: request.method,
          headers: headers,
          body: body,
          redirect: 'follow',
          duplex: 'half'
        });
      };

      try {
        let resp = await forwardRequest(targetOrigin, targetPath);
        if (resp.status >= 500) {
          const ct = resp.headers.get('content-type') || '';
          if (ct.includes('text/html')) {
            return new Response(JSON.stringify({
              message: 'The storefront backend is waking up or deploying on Render. Please refresh in a moment.',
              error: 'Backend service unavailable',
              status: resp.status
            }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        }
        if (isNavRequest || isBannerRequest || isCampaignRequest || isThemeRequest) {
          const fresh = new Response(resp.body, resp);
          fresh.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
          fresh.headers.set('Pragma', 'no-cache');
          return fresh;
        }
        return resp;
      } catch (err) {
        return new Response(JSON.stringify({ 
          message: 'The storefront backend is waking up from cold start on Render. Please refresh in a moment.',
          error: 'Backend temporarily unreachable',
          details: err.message 
        }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // Fallback to static assets
    return env.ASSETS.fetch(request);
  },

  // Keep-alive cron trigger to prevent Render backends from sleeping
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      Promise.allSettled([
        fetch('https://hearth-backend-0bbo.onrender.com/actuator/health'),
        fetch('https://hearth-admin-backend.onrender.com/actuator/health')
      ]).then(results => {
        console.log('Keep-alive pings sent to Render. Results:', results.map(r => r.status));
      }).catch(err => console.error('Keep-alive ping error:', err))
    );
  }
};

export default worker;
