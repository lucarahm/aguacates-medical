import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrate } from 'drizzle-orm/bun-sqlite/migrator';

import { tables } from '@aguacate/shared/db';

import { env } from '../env';

const migrationsFolder = env.MIGRATIONS_DIR || new URL('../../drizzle', import.meta.url).pathname;

export const openDatabase = (path: string) => {
  const sqlite = new Database(path, { create: true });
  sqlite.exec('PRAGMA journal_mode = WAL');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = drizzle(sqlite, { schema: tables });
  migrate(db, { migrationsFolder });
  return db;
};

export type Db = ReturnType<typeof openDatabase>;

export * from './queries';
