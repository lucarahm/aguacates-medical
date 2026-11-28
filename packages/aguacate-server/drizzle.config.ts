import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: '../aguacate-shared/src/db/schema.ts',
  out: './drizzle',
});
