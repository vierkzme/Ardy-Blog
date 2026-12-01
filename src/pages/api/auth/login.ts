import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { jsonError, jsonResponse } from '../../../lib/http';
import { verifyDummyPassword, verifyPassword } from '../../../lib/password';
import {
  checkLoginRateLimit,
  getClientIp,
  recordFailedLogin,
  resetLoginRateLimit,
} from '../../../lib/rate-limit';
import { createSession, setSessionCookie } from '../../../lib/session';
import { formatZodErrors, loginSchema } from '../../../lib/validation';

export const POST: APIRoute = async (context) => {
  const { request, cookies } = context;
  let safeClientAddress: string | undefined;
  try {
    safeClientAddress = context.clientAddress;
  } catch {
    safeClientAddress = undefined;
  }
  const clientIp = getClientIp(request, safeClientAddress);
  const limitStatus = checkLoginRateLimit(clientIp);

  if (!limitStatus.allowed) {
    const minutes = Math.max(1, Math.ceil(limitStatus.retryAfterSeconds / 60));
    return jsonError(
      429,
      `Too many failed login attempts. Please try again in ${minutes} minute(s).`,
      undefined,
      { 'Retry-After': String(limitStatus.retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'Invalid JSON request body.');
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      'Please enter a valid username and password.',
      formatZodErrors(parsed.error),
    );
  }

  const { username, password } = parsed.data;

  const userRows = await db
    .select({
      id: users.id,
      username: users.username,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  const user = userRows[0];
  if (!user) {
    await verifyDummyPassword(password);
    recordFailedLogin(clientIp);
    return jsonError(401, 'Invalid username or password.');
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    recordFailedLogin(clientIp);
    return jsonError(401, 'Invalid username or password.');
  }

  resetLoginRateLimit(clientIp);

  const session = await createSession(user.id);
  setSessionCookie(cookies, session.token, session.expiresAt);

  return jsonResponse({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
    },
  });
};
