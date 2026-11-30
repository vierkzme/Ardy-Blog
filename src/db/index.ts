import 'dotenv/config';
import type { Client } from '@libsql/client/web';
import type { LibSQLDatabase } from 'drizzle-orm/libsql/driver-core';
import * as schema from './schema';

const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
const databaseUrl = rawDatabaseUrl || 'file:local.db';
const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;
const isFileDatabase = databaseUrl.startsWith('file:');
const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

declare global {
  // eslint-disable-next-line no-var
  var __libsqlClient: Client | undefined;
  // eslint-disable-next-line no-var
  var __drizzleDb: LibSQLDatabase<typeof schema> | undefined;
}

async function initDatabase(): Promise<{
  client: Client;
  db: LibSQLDatabase<typeof schema>;
}> {
  if (globalThis.__libsqlClient && globalThis.__drizzleDb) {
    return {
      client: globalThis.__libsqlClient,
      db: globalThis.__drizzleDb,
    };
  }

  if (isFileDatabase) {
    if (isVercel) {
      throw new Error(
        'DATABASE_URL is not configured for Vercel. Set DATABASE_URL (libsql://...) and DATABASE_AUTH_TOKEN in Vercel Environment Variables.',
      );
    }

    const [{ createClient }, { drizzle }] = await Promise.all([
      import('@libsql/client'),
      import('drizzle-orm/libsql'),
    ]);
    const libsqlClient = createClient({
      url: databaseUrl,
      authToken,
    });
    void libsqlClient.execute('PRAGMA foreign_keys = ON;').catch(() => {
      // Ignore pragma errors on read-only or incompatible environments
    });
    const drizzleDb = drizzle(libsqlClient, { schema });

    if (process.env.NODE_ENV !== 'production') {
      globalThis.__libsqlClient = libsqlClient;
      globalThis.__drizzleDb = drizzleDb;
    }

    return { client: libsqlClient, db: drizzleDb };
  }

  const [{ createClient }, { drizzle }] = await Promise.all([
    import('@libsql/client/web'),
    import('drizzle-orm/libsql/web'),
  ]);
  const libsqlClient = createClient({
    url: databaseUrl,
    authToken,
  });
  const drizzleDb = drizzle(libsqlClient, { schema });

  if (process.env.NODE_ENV !== 'production') {
    globalThis.__libsqlClient = libsqlClient;
    globalThis.__drizzleDb = drizzleDb;
  }

  return { client: libsqlClient, db: drizzleDb };
}

const initialized = await initDatabase();

export const client: Client = initialized.client;
export const db: LibSQLDatabase<typeof schema> = initialized.db;
