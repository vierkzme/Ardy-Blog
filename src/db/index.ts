import 'dotenv/config';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';

const databaseUrl = process.env.DATABASE_URL?.trim() || 'file:local.db';
const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;

declare global {
  // eslint-disable-next-line no-var
  var __libsqlClient: Client | undefined;
  // eslint-disable-next-line no-var
  var __drizzleDb: LibSQLDatabase<typeof schema> | undefined;
}

function createLibsqlClient(): Client {
  const client = createClient({
    url: databaseUrl,
    authToken,
  });

  if (databaseUrl.startsWith('file:')) {
    void client.execute('PRAGMA foreign_keys = ON;').catch(() => {
      // Ignore pragma errors on read-only or incompatible environments
    });
  }

  return client;
}

export const client: Client = globalThis.__libsqlClient ?? createLibsqlClient();
export const db: LibSQLDatabase<typeof schema> =
  globalThis.__drizzleDb ?? drizzle(client, { schema });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__libsqlClient = client;
  globalThis.__drizzleDb = db;
}
