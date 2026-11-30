import { createHash, randomBytes } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { eq, lt } from 'drizzle-orm';
import { db } from '../db';
import { sessions, users } from '../db/schema';

export const SESSION_COOKIE_NAME = 'blog_session';
const SESSION_TOKEN_BYTES = 32;
const SESSION_TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ValidatedSession {
  sessionId: string;
  user: App.AuthenticatedUser;
  expiresAt: Date;
}

export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString('hex');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isSecureCookieEnabled(): boolean {
  const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  return import.meta.env.PROD;
}

export async function createSession(userId: number): Promise<{
  token: string;
  sessionId: string;
  expiresAt: Date;
}> {
  const token = generateSessionToken();
  const sessionId = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  // Opportunistically purge expired sessions
  await db.delete(sessions).where(lt(sessions.expiresAt, now));

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt,
  });

  return { token, sessionId, expiresAt };
}

export async function validateSessionToken(
  token: string | undefined,
): Promise<ValidatedSession | null> {
  if (!token || !SESSION_TOKEN_HEX_REGEX.test(token)) {
    return null;
  }

  const sessionId = hashSessionToken(token);
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      username: users.username,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, sessionId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    return null;
  }

  return {
    sessionId: row.sessionId,
    expiresAt: row.expiresAt,
    user: {
      id: row.userId,
      username: row.username,
    },
  };
}

export async function invalidateSession(sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function invalidateSessionByToken(
  token: string | undefined,
): Promise<void> {
  if (!token || !SESSION_TOKEN_HEX_REGEX.test(token)) {
    return;
  }
  const sessionId = hashSessionToken(token);
  await invalidateSession(sessionId);
}

export function setSessionCookie(
  cookies: AstroCookies,
  token: string,
  expiresAt: Date,
): void {
  cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureCookieEnabled(),
    expires: expiresAt,
  });
}

export function clearSessionCookie(cookies: AstroCookies): void {
  cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureCookieEnabled(),
    maxAge: 0,
  });
}
