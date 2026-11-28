import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrate } from 'drizzle-orm/bun-sqlite/migrator';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { tables } from '@aguacate/shared/db';

import { env } from '../env';

const migrationsFolder = env.MIGRATIONS_DIR || new URL('../../drizzle', import.meta.url).pathname;

const openSqlite = (path: string) => {
  if (path === ':memory:') {
    return new Database(path);
  }
  mkdirSync(dirname(path), { recursive: true });
  try {
    return new Database(path, { create: true });
  } catch (error) {
    throw new Error(
      `Cannot open SQLite database at ${resolve(path)}. Check that the directory exists and the user (uid ${process.getuid?.()}) can write to it.`,
      { cause: error },
    );
  }
};

export const openDatabase = (path: string) => {
  const sqlite = openSqlite(path);
  sqlite.exec('PRAGMA journal_mode = WAL');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = drizzle(sqlite, { schema: tables });
  migrate(db, { migrationsFolder });
  return db;
};

export type Db = ReturnType<typeof openDatabase>;

export * from './queries';
