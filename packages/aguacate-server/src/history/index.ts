import { Hono } from 'hono';

// TODO: remove stub
export const historyRoutes = new Hono().get('/history', (c) => c.json([]));
