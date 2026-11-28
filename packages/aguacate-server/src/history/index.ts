import { Hono } from 'hono';

export const historyRoutes = new Hono().get('/history', (c) => c.json([]));
