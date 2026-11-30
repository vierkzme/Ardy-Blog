import type { APIRoute } from 'astro';
import { jsonResponse } from '../../../lib/http';
import {
  clearSessionCookie,
  invalidateSession,
  invalidateSessionByToken,
  SESSION_COOKIE_NAME,
} from '../../../lib/session';

export const POST: APIRoute = async ({ cookies, locals }) => {
  if (locals.sessionId) {
    await invalidateSession(locals.sessionId);
  } else {
    const token = cookies.get(SESSION_COOKIE_NAME)?.value;
    await invalidateSessionByToken(token);
  }

  clearSessionCookie(cookies);
  return jsonResponse({ ok: true });
};
