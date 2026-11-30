import 'dotenv/config';
import path from 'node:path';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { client, db } from './index';

async function runMigrations(): Promise<void> {
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  console.log(`Running database migrations from ${migrationsFolder}...`);

  await migrate(db, { migrationsFolder });

  console.log('Database migrations completed successfully.');
}

runMigrations()
  .catch((error: unknown) => {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  })
  .finally(() => {
    client.close();
  });
