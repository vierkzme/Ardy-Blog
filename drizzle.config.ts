import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL || 'file:local.db';
const authToken = process.env.DATABASE_AUTH_TOKEN?.trim();
const isTurso = Boolean(authToken) || databaseUrl.startsWith('libsql://');

export default defineConfig(
  isTurso
    ? {
        dialect: 'turso',
        schema: './src/db/schema.ts',
        out: './drizzle',
        dbCredentials: {
          url: databaseUrl,
          authToken: authToken || undefined,
        },
      }
    : {
        dialect: 'sqlite',
        schema: './src/db/schema.ts',
        out: './drizzle',
        dbCredentials: {
          url: databaseUrl,
        },
      },
);
