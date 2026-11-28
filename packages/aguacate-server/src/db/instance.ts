import { env } from '../env';
import { openDatabase, type Db } from './index';

let instance: Db | undefined;

/** The one database handle of the server process, opened on first use from `env.DATABASE_PATH`. */
export const getDb = (): Db => {
  instance ??= openDatabase(env.DATABASE_PATH);
  return instance;
};
