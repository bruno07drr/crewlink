// Lightweight, dependency-free security middleware for the Mini App server:
// security headers + in-memory rate limiting. In-memory state is per-process,
// which is fine for the current single-instance deployment; a multi-instance
// host would swap the limiter store for Redis.

// ───────────────────────── Security headers ─────────────────────────
// CSP is scoped to exactly what the app loads: its own assets, the Telegram
// Web App SDK (telegram.org), and Google Fonts (styles.css @imports them).
// frame-ancestors allows embedding only by Telegram (web.telegram.org etc.) —
// mobile webviews load it top-level and are unaffected.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://telegram.org",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors https://telegram.org https://*.telegram.org",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function securityHeaders(_req, res, next) {
  res.set('Content-Security-Policy', CSP);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), payment=()');
  // Honoured only over HTTPS (ignored on plain HTTP), so safe to always send.
  res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  next();
}

// ───────────────────────── Rate limiting ─────────────────────────
// Fixed-window counter keyed by the authenticated user (falls back to IP for
// pre-auth). Cheap and good enough to stop spam / runaway AI cost / accidental
// request loops. Stack two limiters (per-minute + per-day) on costly endpoints.
const buckets = new Map(); // key -> { count, resetAt }

export function rateLimit({ windowMs, max, name = 'rl' }) {
  return (req, res, next) => {
    const id = req.uid || req.ip || 'anon';
    const key = `${name}:${id}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(key, b);
    }
    b.count++;
    if (b.count > max) {
      const retry = Math.max(1, Math.ceil((b.resetAt - now) / 1000));
      res.set('Retry-After', String(retry));
      return res.status(429).json({ error: 'rate_limited', retry_after: retry });
    }
    next();
  };
}

// Periodically drop expired buckets so the map can't grow unbounded.
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
}, 5 * 60 * 1000).unref?.();
