import { randomBytes } from 'node:crypto';
import { defineMiddleware } from 'astro:middleware';
import { getSiteUrl } from './config/site';
import { jsonError } from './lib/http';
import { SESSION_COOKIE_NAME, validateSessionToken } from './lib/session';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function buildCsp(nonce: string): string {
  if (import.meta.env.DEV) {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' https: data:",
      "font-src 'self'",
      "connect-src 'self' ws: wss:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
  }

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function isAllowedOrigin(request: Request, requestUrl: URL): boolean {
  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');

  let candidateOrigin: string | null = null;
  if (originHeader) {
    candidateOrigin = originHeader;
  } else if (refererHeader) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      return false;
    }
  } else {
    return false;
  }

  const allowedOrigins = new Set<string>([requestUrl.origin]);

  try {
    allowedOrigins.add(new URL(getSiteUrl(requestUrl.origin)).origin);
  } catch {
    // Ignore malformed SITE_URL override
  }

  const trustProxy = process.env.TRUST_PROXY?.trim().toLowerCase() === 'true';
  if (trustProxy) {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedProto && forwardedHost) {
      allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);
    }
  }

  return allowedOrigins.has(candidateOrigin);
}

function applySecurityHeaders(
  response: Response,
  options: {
    nonce: string;
    pathname: string;
    isHttps: boolean;
    isPublicImage?: boolean;
  },
): Response {
  const headers = new Headers(response.headers);

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (!options.isPublicImage || !headers.has('Content-Security-Policy')) {
    headers.set('Content-Security-Policy', buildCsp(options.nonce));
  }

  if (import.meta.env.PROD && options.isHttps) {
    headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }

  if (
    !options.isPublicImage &&
    (options.pathname === '/admin' ||
      options.pathname.startsWith('/admin/') ||
      options.pathname.startsWith('/api/'))
  ) {
    headers.set('Cache-Control', 'no-store');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const nonce = randomBytes(16).toString('base64');
  context.locals.cspNonce = nonce;
  context.locals.user = null;
  context.locals.sessionId = null;

  const { pathname } = context.url;
  const method = context.request.method.toUpperCase();
  const isPublicImage =
    method === 'GET' && /^\/api\/images\/[a-f0-9]{32}$/.test(pathname);
  const trustProxy = process.env.TRUST_PROXY?.trim().toLowerCase() === 'true';
  const forwardedProto = trustProxy
    ? context.request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
    : undefined;
  const isHttps =
    context.url.protocol === 'https:' || forwardedProto === 'https';

  const headerOptions = { nonce, pathname, isHttps, isPublicImage };

  // Defense-in-depth CSRF Origin check for all mutating API requests
  if (
    pathname.startsWith('/api/') &&
    MUTATING_METHODS.has(context.request.method.toUpperCase())
  ) {
    if (!isAllowedOrigin(context.request, context.url)) {
      return applySecurityHeaders(
        jsonError(403, 'Forbidden: invalid request origin.'),
        headerOptions,
      );
    }
  }

  // Validate session token from HttpOnly cookie against DB on every request
  const sessionToken = context.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionToken) {
    const validated = await validateSessionToken(sessionToken);
    if (validated) {
      context.locals.user = validated.user;
      context.locals.sessionId = validated.sessionId;
    }
  }

  // Protect all /admin/* routes except /admin/login
  const isAdminRoute =
    pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminLoginRoute =
    pathname === '/admin/login' || pathname === '/admin/login/';

  if (isAdminRoute && !isAdminLoginRoute && !context.locals.user) {
    const requestedPath = `${pathname}${context.url.search}`;
    const loginUrl = `/admin/login?next=${encodeURIComponent(requestedPath)}`;
    return applySecurityHeaders(context.redirect(loginUrl, 302), headerOptions);
  }

  // Protect all /api/posts/* and non-public /api/images* endpoints
  const isProtectedPostsApi =
    pathname === '/api/posts' || pathname.startsWith('/api/posts/');
  const isProtectedImagesApi =
    (pathname === '/api/images' || pathname.startsWith('/api/images/')) &&
    !isPublicImage;

  if ((isProtectedPostsApi || isProtectedImagesApi) && !context.locals.user) {
    return applySecurityHeaders(
      jsonError(401, 'Unauthorized. Please sign in to continue.'),
      headerOptions,
    );
  }

  const response = await next();
  return applySecurityHeaders(response, headerOptions);
});
