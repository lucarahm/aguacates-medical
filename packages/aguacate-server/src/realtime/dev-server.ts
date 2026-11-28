import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { realtimeDevRoutes } from './dev';

const app = new Hono();

app.use(
  '/api/*',
  cors({
    origin: ['http://127.0.0.1:5174', 'http://localhost:5174'],
    allowMethods: ['POST', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
  }),
);
app.route('/', realtimeDevRoutes);

export default {
  hostname: '127.0.0.1',
  port: 8788,
  fetch: app.fetch,
};
