import { Database } from 'bun:sqlite';

export const openDatabase = (path: string): Database => {
  const db = new Database(path, { create: true });
  db.exec('PRAGMA journal_mode = WAL');
  return db;
};
